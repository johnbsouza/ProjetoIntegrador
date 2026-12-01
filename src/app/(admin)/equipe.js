import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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

export default function TelaEquipeAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();
  const [membros, setMembros] = useState([]);
  const [comissoesInput, setComissoesInput] = useState({});
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'usuarios'),
      (snapshot) => {
        const lista = [];
        snapshot.forEach((docSnap) => {
          const dados = docSnap.data();
          if (dados.nivelAcesso === 'profissional') {
            lista.push({ id: docSnap.id, ...dados });
          }
        });
        setMembros(lista);
        setCarregando(false);
      },
      (erro) => {
        console.error('Erro ao buscar equipe:', erro);
        setCarregando(false);
      }
    );

    return () => unsubscribe();
  }, []);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  async function salvarComissao(id) {
    const valorBruto = comissoesInput[id];
    const percentual = Number(valorBruto);
    if (Number.isNaN(percentual) || percentual < 0 || percentual > 100) {
      Alert.alert('Comissão inválida', 'Digite uma porcentagem entre 0 e 100.');
      return;
    }

    try {
      await updateDoc(doc(db, 'usuarios', id), {
        comissaoPorcentagem: percentual,
      });
      setComissoesInput((prev) => ({ ...prev, [id]: '' }));
      Alert.alert('Sucesso', 'Comissão atualizada.');
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível atualizar a comissão.');
    }
  }

  return (
    <SafeAreaView style={[styles.tela, { backgroundColor: tema.bgPrimary }]}>
      <StatusBar barStyle="light-content" backgroundColor={tema.bgPrimary} translucent />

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
          style={[
            styles.tituloTopo,
            { color: tema.textPrimary, fontSize: tema.fontSize(20) },
          ]}
        >
          Equipe & Comissões
        </Text>
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={membros}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 88 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Nenhuma profissional encontrada.
            </Text>
          }
          renderItem={({ item }) => {
            const nome = item.nome || 'Profissional';
            const comissaoAtual = item.comissaoPorcentagem ?? 50;
            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tema.bgSurface,
                    borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}>
                  {nome}
                </Text>
                <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(12), marginTop: 2 }}>
                  {item.email || ''}
                </Text>
                <Text style={{ color: tema.accent, fontWeight: 'bold', fontSize: tema.fontSize(13), marginTop: 8 }}>
                  Comissão atual: {comissaoAtual}%
                </Text>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: tema.bgElevated,
                        color: tema.textPrimary,
                        borderColor: tema.borderSubtle,
                        fontSize: tema.fontSize(14),
                        minHeight: tema.minTouchHeight,
                      },
                    ]}
                    placeholder="Nova %"
                    placeholderTextColor={tema.textMuted}
                    keyboardType="numeric"
                    maxLength={3}
                    value={comissoesInput[item.id] || ''}
                    onChangeText={(txt) => setComissoesInput((prev) => ({ ...prev, [item.id]: txt }))}
                  />
                  <TouchableOpacity
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    style={[
                      styles.btnSalvar,
                      { backgroundColor: tema.accent, minHeight: tema.minTouchHeight },
                    ]}
                    onPress={() => salvarComissao(item.id)}
                  >
                    <Text style={{ color: tema.textOnAccent, fontWeight: 'bold', fontSize: tema.fontSize(14) }}>
                      Salvar
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', marginVertical: 15 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  tituloTopo: { fontWeight: 'bold', marginLeft: 12, letterSpacing: 0.4 },
  lista: {},
  vazioTexto: { textAlign: 'center', marginTop: 36 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1 },
  cardTitulo: { fontWeight: 'bold' },
  input: { flex: 1, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14 },
  btnSalvar: { paddingHorizontal: 20, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});