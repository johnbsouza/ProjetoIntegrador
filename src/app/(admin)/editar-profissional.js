import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function EditarProfissionalScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams();
  const { tema, config } = useAcessibilidade();

  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [especialidades, setEspecialidades] = useState('');
  const [comissao, setComissao] = useState('50');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    async function carregarProfissional() {
      if (!id) {
        setCarregando(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'usuarios', String(id)));
        if (snap.exists()) {
          const dados = snap.data();
          setNome(dados.nome || '');
          setTelefone(dados.telefone || '');
          setEspecialidades(dados.especialidades || '');
          setComissao(String(dados.comissaoPorcentagem ?? 50));
        }
      } catch (error) {
        console.error('Erro ao carregar profissional:', error);
      } finally {
        setCarregando(false);
      }
    }
    carregarProfissional();
  }, [id]);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  async function salvarProfissional() {
    if (!id) return;
    const comissaoNum = Number(comissao);
    if (!nome.trim()) {
      Alert.alert('Nome', 'Informe o nome da profissional.');
      return;
    }
    if (Number.isNaN(comissaoNum) || comissaoNum < 0 || comissaoNum > 100) {
      Alert.alert('Comissão', 'Informe uma porcentagem entre 0 e 100.');
      return;
    }

    setSalvando(true);
    try {
      await updateDoc(doc(db, 'usuarios', String(id)), {
        nome: nome.trim(),
        telefone: telefone.trim(),
        especialidades: especialidades.trim(),
        comissaoPorcentagem: comissaoNum,
      });
      Alert.alert('Sucesso', 'Profissional atualizada com sucesso!', [
        { text: 'OK', onPress: () => router.push('/(admin)/lista-profissionais') },
      ]);
    } catch (error) {
      console.error('Erro ao atualizar profissional:', error);
      Alert.alert('Erro', 'Não foi possível salvar as alterações.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <SafeAreaView style={[styles.tela, { backgroundColor: tema.bgPrimary }]}>
      <StatusBar barStyle="light-content" backgroundColor={tema.bgPrimary} translucent />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 88 + tema.espacoExtra },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Abrir menu lateral"
            style={[
              styles.menuButton,
              {
                minWidth: tema.minTouchHeight,
                minHeight: tema.minTouchHeight,
              },
            ]}
            onPress={abrirMenuLateral}
          >
            <Ionicons name="menu" size={24} color={tema.accent} accessible={false} />
          </TouchableOpacity>
          <Text
            accessibilityRole="header"
            style={[styles.tituloTopo, { color: tema.textPrimary, fontSize: tema.fontSize(20) }]}
          >
            Editar Profissional
          </Text>
        </View>

        {carregando ? (
          <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}>Nome</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: tema.bgSurface,
                  color: tema.textPrimary,
                  borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  fontSize: tema.fontSize(15),
                  minHeight: tema.minTouchHeight,
                },
              ]}
              placeholder="Nome completo"
              placeholderTextColor={tema.textMuted}
              value={nome}
              onChangeText={setNome}
            />

            <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}>Telefone</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: tema.bgSurface,
                  color: tema.textPrimary,
                  borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  fontSize: tema.fontSize(15),
                  minHeight: tema.minTouchHeight,
                },
              ]}
              placeholder="(11) 99999-9999"
              placeholderTextColor={tema.textMuted}
              keyboardType="phone-pad"
              value={telefone}
              onChangeText={setTelefone}
            />

            <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}>
              Especialidades
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: tema.bgSurface,
                  color: tema.textPrimary,
                  borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  fontSize: tema.fontSize(15),
                  minHeight: tema.minTouchHeight,
                },
              ]}
              placeholder="Ex: Manicure em gel, Spa dos pés"
              placeholderTextColor={tema.textMuted}
              value={especialidades}
              onChangeText={setEspecialidades}
            />

            <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}>
              Comissão (%)
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: tema.bgSurface,
                  color: tema.textPrimary,
                  borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  fontSize: tema.fontSize(15),
                  minHeight: tema.minTouchHeight,
                },
              ]}
              placeholder="50"
              placeholderTextColor={tema.textMuted}
              keyboardType="numeric"
              maxLength={3}
              value={comissao}
              onChangeText={setComissao}
            />

            <TouchableOpacity
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              style={[
                styles.btnSalvar,
                { backgroundColor: tema.accent, minHeight: Math.max(50, tema.minTouchHeight) },
              ]}
              onPress={salvarProfissional}
              disabled={salvando}
            >
              {salvando ? (
                <ActivityIndicator color={tema.textOnAccent} />
              ) : (
                <Text style={{ color: tema.textOnAccent, fontWeight: 'bold', fontSize: tema.fontSize(16) }}>
                  Salvar Alterações
                </Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 15 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  tituloTopo: { fontWeight: 'bold', marginLeft: 12, letterSpacing: 0.4 },
  label: { fontWeight: '600', marginBottom: 8 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 13,
    marginBottom: 16,
  },
  btnSalvar: {
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
});