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

export default function TelaDespesasAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();
  const [despesas, setDespesas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [modalVisivel, setModalVisivel] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState('Operacional');
  const [valorFormatado, setValorFormatado] = useState('');

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'despesas'),
      (snapshot) => {
        const lista = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
        setDespesas(lista);
        setCarregando(false);
      },
      (erro) => {
        console.error('Erro ao buscar despesas:', erro);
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

  const totalDespesas = useMemo(
    () => despesas.reduce((acc, item) => acc + Number(item.valor || 0), 0),
    [despesas]
  );

  async function salvarDespesa() {
    const valorNum = Number(valorFormatado.replace(/[^\d]/g, '')) / 100;
    if (!titulo.trim()) {
      Alert.alert('Título', 'Informe o título da despesa.');
      return;
    }
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      Alert.alert('Valor', 'Informe um valor válido.');
      return;
    }

    try {
      await addDoc(collection(db, 'despesas'), {
        titulo: titulo.trim(),
        categoria: categoria.trim() || 'Operacional',
        valor: valorNum,
        criadoEm: serverTimestamp(),
      });
      setTitulo('');
      setCategoria('Operacional');
      setValorFormatado('');
      setModalVisivel(false);
    } catch (error) {
      console.error('Erro ao salvar despesa:', error);
      Alert.alert('Erro', 'Não foi possível salvar a despesa.');
    }
  }

  function excluirDespesa(id) {
    Alert.alert('Excluir despesa', 'Deseja realmente excluir esta despesa?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(doc(db, 'despesas', id));
          } catch (error) {
            Alert.alert('Erro', 'Não foi possível excluir a despesa.');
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
          Despesas
        </Text>
        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Adicionar nova despesa"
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
          styles.resumoCard,
          {
            backgroundColor: tema.bgSurface,
            borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
          },
        ]}
      >
        <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(12) }}>Total de Despesas</Text>
        <Text style={[styles.totalValor, { color: tema.danger, fontSize: tema.fontSize(22) }]}>
          R$ {totalDespesas.toFixed(2).replace('.', ',')}
        </Text>
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={despesas}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 88 + tema.espacoExtra, gap: 10 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Nenhuma despesa registrada.
            </Text>
          }
          renderItem={({ item }) => (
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
                  {item.titulo}
                </Text>
                {!config.modoCalmo && (
                  <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(12), marginTop: 2 }}>
                    {item.categoria || 'Operacional'}
                  </Text>
                )}
              </View>
              <Text
                style={{
                  color: tema.danger,
                  fontWeight: 'bold',
                  fontSize: tema.fontSize(15),
                  marginRight: 10,
                }}
              >
                R$ {Number(item.valor || 0).toFixed(2).replace('.', ',')}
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
                onPress={() => excluirDespesa(item.id)}
              >
                <Ionicons name="trash-outline" size={17} color={tema.danger} accessible={false} />
              </TouchableOpacity>
            </View>
          )}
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
              Nova Despesa
            </Text>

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
              placeholder="Título da despesa"
              placeholderTextColor={tema.textMuted}
              value={titulo}
              onChangeText={setTitulo}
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
              placeholder="Categoria (ex: Aluguel, Insumos, Energia)"
              placeholderTextColor={tema.textMuted}
              value={categoria}
              onChangeText={setCategoria}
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
                onPress={salvarDespesa}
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
  resumoCard: { padding: 18, borderRadius: 16, borderWidth: 1, marginBottom: 16 },
  totalValor: { fontWeight: 'bold', marginTop: 4 },
  lista: {},
  vazioTexto: { textAlign: 'center', marginTop: 32 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, borderWidth: 1 },
  cardTitulo: { fontWeight: 'bold' },
  acaoBtn: { borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalFundo: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.72)', justifyContent: 'center', padding: 20 },
  modalCard: { padding: 22, borderRadius: 20, borderWidth: 1 },
  modalTitulo: { fontWeight: 'bold', textAlign: 'center', marginBottom: 16 },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12 },
  modalBtnCancelar: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalBtnSalvar: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});