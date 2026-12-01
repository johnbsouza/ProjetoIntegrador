import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useState } from 'react';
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

export default function NovoProfissionalScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [especialidades, setEspecialidades] = useState('');
  const [comissao, setComissao] = useState('50');
  const [salvando, setSalvando] = useState(false);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  async function cadastrarProfissional() {
    const comissaoNum = Number(comissao);
    if (!nome.trim() || !email.trim()) {
      Alert.alert('Campos obrigatórios', 'Informe o nome e o e-mail da profissional.');
      return;
    }
    if (Number.isNaN(comissaoNum) || comissaoNum < 0 || comissaoNum > 100) {
      Alert.alert('Comissão', 'Informe uma porcentagem entre 0 e 100.');
      return;
    }

    setSalvando(true);
    try {
      await addDoc(collection(db, 'usuarios'), {
        nome: nome.trim(),
        email: email.trim().toLowerCase(),
        telefone: telefone.trim(),
        especialidades: especialidades.trim(),
        nivelAcesso: 'profissional',
        comissaoPorcentagem: comissaoNum,
        criadoEm: serverTimestamp(),
      });
      Alert.alert('Sucesso', 'Profissional cadastrada com sucesso!', [
        { text: 'OK', onPress: () => router.push('/(admin)/lista-profissionais') },
      ]);
    } catch (error) {
      console.error('Erro ao cadastrar profissional:', error);
      Alert.alert('Erro', 'Não foi possível cadastrar a profissional.');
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
            Nova Profissional
          </Text>
        </View>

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

        <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}>E-mail</Text>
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
          placeholder="profissional@email.com"
          placeholderTextColor={tema.textMuted}
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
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
          placeholder="Ex: Alongamento, Manicure, Spa"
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
          onPress={cadastrarProfissional}
          disabled={salvando}
        >
          {salvando ? (
            <ActivityIndicator color={tema.textOnAccent} />
          ) : (
            <Text style={{ color: tema.textOnAccent, fontWeight: 'bold', fontSize: tema.fontSize(16) }}>
              Cadastrar Profissional
            </Text>
          )}
        </TouchableOpacity>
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