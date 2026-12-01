import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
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

export default function TelaCaixaAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();
  const [lancamentos, setLancamentos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [modalVisivel, setModalVisivel] = useState(false);
  const [tipo, setTipo] = useState('entrada');
  const [descricao, setDescricao] = useState('');
  const [valorFormatado, setValorFormatado] = useState('');

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'caixa'),
      (snapshot) => {
        const lista = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setLancamentos(lista);
        setCarregando(false);
      },
      (erro) => {
        console.error('Erro ao buscar lançamentos do caixa:', erro);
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

  function formatarMoeda(valor) {
    const apenasNumeros = String(valor || '').replace(/\D/g, '');
    const numero = Number(apenasNumeros) / 100;
    return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  const resumo = useMemo(() => {
    let entradas = 0;
    let saidas = 0;
    lancamentos.forEach((item) => {
      const v = Number(item.valor || 0);
      if (item.tipo === 'saida') {
        saidas += v;
      } else {
        entradas += v;
      }
    });
    return {
      entradas,
      saidas,
      saldo: entradas - saidas,
    };
  }, [lancamentos]);

  async function salvarLancamento() {
    const valorNum = Number(valorFormatado.replace(/[^\d]/g, '')) / 100;
    if (!descricao.trim()) {
      Alert.alert('Descrição', 'Informe a descrição do lançamento.');
      return;
    }
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      Alert.alert('Valor', 'Informe um valor válido.');
      return;
    }

    try {
      await addDoc(collection(db, 'caixa'), {
        tipo,
        descricao: descricao.trim(),
        valor: valorNum,
        criadoEm: serverTimestamp(),
      });
      setDescricao('');
      setValorFormatado('');
      setTipo('entrada');
      setModalVisivel(false);
    } catch (error) {
      console.error('Erro ao salvar lançamento:', error);
      Alert.alert('Erro', 'Não foi possível registrar o lançamento.');
    }
  }

  function excluirLancamento(id) {
    Alert.alert('Excluir lançamento', 'Deseja remover este registro do caixa?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(doc(db, 'caixa', id));
          } catch (error) {
            Alert.alert('Erro', 'Não foi possível excluir o lançamento.');
          }
        },
      },
    ]);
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
          Caixa
        </Text>
        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Novo lançamento no caixa"
          style={[
            styles.addButton,
            {
              minWidth: tema.minTouchHeight,
              minHeight: tema.minTouchHeight,
              backgroundColor: tema.accent,
            },
          ]}
          onPress={() => setModalVisivel(true)}
        >
          <Ionicons name="add" size={22} color={tema.textOnAccent} accessible={false} />
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.saldoCard,
          {
            backgroundColor: tema.bgSurface,
            borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
          },
        ]}
      >
        <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(12) }}>Saldo Atual</Text>
        <Text style={[styles.saldoValor, { color: tema.accent, fontSize: tema.fontSize(24) }]}>
          R$ {resumo.saldo.toFixed(2).replace('.', ',')}
        </Text>
        <View style={styles.totaisRow}>
          <Text style={{ color: tema.textPrimary, fontSize: tema.fontSize(13) }}>
            Entradas: R$ {resumo.entradas.toFixed(2).replace('.', ',')}
          </Text>
          <Text style={{ color: tema.danger, fontSize: tema.fontSize(13) }}>
            Saídas: R$ {resumo.saidas.toFixed(2).replace('.', ',')}
          </Text>
        </View>
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={lancamentos}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 88 + tema.espacoExtra, gap: 10 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Nenhum lançamento registrado.
            </Text>
          }
          renderItem={({ item }) => {
            const isSaida = item.tipo === 'saida';
            const valorNum = Number(item.valor || 0);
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
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(15) }]}>
                    {item.descricao}
                  </Text>
                  <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(12), marginTop: 2 }}>
                    {isSaida ? 'Saída' : 'Entrada'}
                  </Text>
                </View>
                <Text
                  style={{
                    color: isSaida ? tema.danger : tema.accent,
                    fontWeight: 'bold',
                    fontSize: tema.fontSize(15),
                    marginRight: 10,
                  }}
                >
                  {isSaida ? '-' : '+'} R$ {valorNum.toFixed(2).replace('.', ',')}
                </Text>
                <TouchableOpacity
                  hitSlop={tema.hitSlopPadrao}
                  accessibilityRole="button"
                  style={[
                    styles.acaoBtn,
                    {
                      minWidth: tema.minTouchHeight,
                      minHeight: tema.minTouchHeight,
                      backgroundColor: tema.dangerSoft,
                      borderColor: tema.danger,
                    },
                  ]}
                  onPress={() => excluirLancamento(item.id)}
                >
                  <Ionicons name="trash-outline" size={17} color={tema.danger} accessible={false} />
                </TouchableOpacity>
              </View>
            );
          }}
        />
      )}

      <Modal
        visible={modalVisivel}
        animationType="slide"
        transparent
        accessibilityViewIsModal
        onRequestClose={() => setModalVisivel(false)}
      >
        <View style={styles.modalFundo}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.modalTitulo, { color: tema.accent, fontSize: tema.fontSize(20) }]}>
              Novo Lançamento
            </Text>

            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              {['entrada', 'saida'].map((opcaoTipo) => {
                const selecionado = tipo === opcaoTipo;
                return (
                  <TouchableOpacity
                    key={opcaoTipo}
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    style={[
                      styles.tipoBtn,
                      {
                        backgroundColor: selecionado ? tema.accent : tema.bgElevated,
                        minHeight: tema.minTouchHeight,
                      },
                    ]}
                    onPress={() => setTipo(opcaoTipo)}
                  >
                    <Text
                      style={{
                        color: selecionado ? tema.textOnAccent : tema.textPrimary,
                        fontWeight: 'bold',
                        fontSize: tema.fontSize(14),
                        textTransform: 'capitalize',
                      }}
                    >
                      {opcaoTipo}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: tema.borderSubtle,
                  fontSize: tema.fontSize(15),
                  minHeight: tema.minTouchHeight,
                },
              ]}
              placeholder="Descrição (ex: Pagamento serviço, Troco)"
              placeholderTextColor={tema.textMuted}
              value={descricao}
              onChangeText={setDescricao}
            />

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: tema.borderSubtle,
                  fontSize: tema.fontSize(15),
                  minHeight: tema.minTouchHeight,
                },
              ]}
              placeholder="Valor (R$)"
              placeholderTextColor={tema.textMuted}
              keyboardType="numeric"
              value={valorFormatado}
              onChangeText={(txt) => setValorFormatado(formatarMoeda(txt))}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.modalBtnCancelar,
                  { backgroundColor: tema.bgElevated, minHeight: tema.minTouchHeight },
                ]}
                onPress={() => setModalVisivel(false)}
              >
                <Text style={{ color: tema.textPrimary, fontWeight: 'bold', fontSize: tema.fontSize(14) }}>
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.modalBtnSalvar,
                  { backgroundColor: tema.accent, minHeight: tema.minTouchHeight },
                ]}
                onPress={salvarLancamento}
              >
                <Text style={{ color: tema.textOnAccent, fontWeight: 'bold', fontSize: tema.fontSize(14) }}>
                  Salvar
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 15 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  addButton: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  tituloTopo: { fontWeight: 'bold', letterSpacing: 0.4, flex: 1, marginLeft: 12 },
  saldoCard: { padding: 18, borderRadius: 16, borderWidth: 1, marginBottom: 16 },
  saldoValor: { fontWeight: 'bold', marginTop: 4 },
  totaisRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  lista: {},
  vazioTexto: { textAlign: 'center', marginTop: 32 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, borderWidth: 1 },
  cardTitulo: { fontWeight: 'bold' },
  acaoBtn: { borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalFundo: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.72)', justifyContent: 'center', padding: 20 },
  modalCard: { padding: 22, borderRadius: 20, borderWidth: 1 },
  modalTitulo: { fontWeight: 'bold', textAlign: 'center', marginBottom: 16 },
  tipoBtn: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12 },
  modalBtnCancelar: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalBtnSalvar: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});