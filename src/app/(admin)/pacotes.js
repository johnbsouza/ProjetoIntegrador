import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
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
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function TelaPacotesAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  const [pacotes, setPacotes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [modalVisivel, setModalVisivel] = useState(false);
  const [pacoteEditando, setPacoteEditando] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valorFormatado, setValorFormatado] = useState('');

  useEffect(() => {
    let unsubSnapshot = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }

      if (!user) {
        setPacotes([]);
        setCarregando(false);
        return;
      }

      setCarregando(true);

      unsubSnapshot = onSnapshot(
        collection(db, 'pacotes'),
        (snapshot) => {
          const lista = snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));
          setPacotes(lista);
          setCarregando(false);
        },
        (erro) => {
          if (erro.code !== 'permission-denied') {
            console.error('Erro ao buscar pacotes:', erro);
          }
          setCarregando(false);
        }
      );
    });

    return () => {
      if (unsubSnapshot) unsubSnapshot();
      unsubAuth();
    };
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

  function formatarNumeroParaInput(valorNumerico) {
    const centavos = Math.round(Number(valorNumerico || 0) * 100);
    return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function abrirModalNovo() {
    setPacoteEditando(null);
    setNome('');
    setDescricao('');
    setValorFormatado('');
    setModalVisivel(true);
  }

  function abrirModalEditar(pacote) {
    setPacoteEditando(pacote);
    setNome(pacote.nome || '');
    setDescricao(pacote.descricao || '');
    setValorFormatado(formatarNumeroParaInput(pacote.valor ?? pacote.preco ?? 0));
    setModalVisivel(true);
  }

  function fecharModal() {
    setModalVisivel(false);
    setPacoteEditando(null);
    setNome('');
    setDescricao('');
    setValorFormatado('');
  }

  async function salvarPacote() {
    const valorNum = Number(valorFormatado.replace(/[^\d]/g, '')) / 100;

    if (!nome.trim()) {
      Alert.alert('Nome obrigatório', 'Informe o nome do pacote.');
      return;
    }
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      Alert.alert('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        nome: nome.trim(),
        descricao: descricao.trim(),
        valor: valorNum,
        preco: valorNum,
      };

      if (pacoteEditando) {
        await updateDoc(doc(db, 'pacotes', pacoteEditando.id), {
          ...payload,
          atualizadoEm: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, 'pacotes'), {
          ...payload,
          criadoEm: serverTimestamp(),
        });
      }

      fecharModal();
    } catch (error) {
      console.error('Erro ao salvar pacote:', error);
      Alert.alert('Erro', 'Não foi possível salvar o pacote.');
    } finally {
      setSalvando(false);
    }
  }

  function excluirPacote(pacote) {
    Alert.alert(
      'Excluir pacote',
      `Deseja remover o pacote "${pacote.nome || 'selecionado'}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'pacotes', pacote.id));
            } catch (error) {
              console.error('Erro ao excluir pacote:', error);
              Alert.alert('Erro', 'Não foi possível excluir o pacote.');
            }
          },
        },
      ]
    );
  }

  const bordaPadrao = config.altoContraste ? tema.accentBorder : tema.borderSubtle;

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
          Pacotes de Serviços
        </Text>

        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Adicionar novo pacote"
          style={[
            styles.addButton,
            {
              minWidth: Math.max(40, tema.minTouchHeight),
              minHeight: Math.max(40, tema.minTouchHeight),
              backgroundColor: tema.accent,
            },
          ]}
          onPress={abrirModalNovo}
        >
          <Ionicons name="add" size={22} color={tema.textOnAccent} accessible={false} />
        </TouchableOpacity>
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={pacotes}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 88 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Nenhum pacote cadastrado.
            </Text>
          }
          renderItem={({ item }) => {
            const valorNum = Number(item.valor ?? item.preco ?? 0);
            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tema.bgSurface,
                    borderColor: bordaPadrao,
                  },
                ]}
              >
                <View style={styles.cardInfo}>
                  <Text
                    style={[
                      styles.cardTitulo,
                      { color: tema.textPrimary, fontSize: tema.fontSize(16) },
                    ]}
                  >
                    {item.nome || 'Pacote'}
                  </Text>
                  {Boolean(item.descricao) && !config.modoCalmo && (
                    <Text
                      style={[
                        styles.cardDescricao,
                        { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                      ]}
                    >
                      {item.descricao}
                    </Text>
                  )}
                </View>

                <Text
                  style={[
                    styles.cardPreco,
                    { color: tema.accent, fontSize: tema.fontSize(15) },
                  ]}
                >
                  R$ {valorNum.toFixed(2).replace('.', ',')}
                </Text>

                <View style={styles.acoesColuna}>
                  <TouchableOpacity
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar pacote ${item.nome || ''}`}
                    style={[
                      styles.acaoBtn,
                      {
                        minWidth: Math.max(38, tema.minTouchHeight),
                        minHeight: Math.max(38, tema.minTouchHeight),
                        backgroundColor: tema.bgElevated,
                        borderColor: bordaPadrao,
                      },
                    ]}
                    onPress={() => abrirModalEditar(item)}
                  >
                    <Ionicons name="create-outline" size={18} color={tema.accent} accessible={false} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityLabel={`Excluir pacote ${item.nome || ''}`}
                    style={[
                      styles.acaoBtn,
                      {
                        minWidth: Math.max(38, tema.minTouchHeight),
                        minHeight: Math.max(38, tema.minTouchHeight),
                        backgroundColor: tema.dangerSoft,
                        borderColor: tema.danger,
                      },
                    ]}
                    onPress={() => excluirPacote(item)}
                  >
                    <Ionicons name="trash-outline" size={18} color={tema.danger} accessible={false} />
                  </TouchableOpacity>
                </View>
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
        onRequestClose={fecharModal}
      >
        <View style={styles.modalFundo}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: tema.bgSurface,
                borderColor: bordaPadrao,
              },
            ]}
          >
            <Text
              style={[
                styles.modalTitulo,
                { color: tema.accent, fontSize: tema.fontSize(19) },
              ]}
            >
              {pacoteEditando ? 'Editar Pacote' : 'Novo Pacote'}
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
              placeholder="Nome do pacote (ex: 4 Mãos + 2 Pés)"
              placeholderTextColor={tema.textMuted}
              value={nome}
              onChangeText={setNome}
            />

            <TextInput
              style={[
                styles.input,
                styles.inputMultiline,
                {
                  backgroundColor: tema.bgElevated,
                  color: tema.textPrimary,
                  borderColor: tema.borderSubtle,
                  fontSize: tema.fontSize(14),
                  minHeight: Math.max(76, tema.minTouchHeight),
                },
              ]}
              placeholder="Descrição das sessões ou regras"
              placeholderTextColor={tema.textMuted}
              multiline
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

            <View style={styles.modalAcoesRow}>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.modalBtnCancelar,
                  { backgroundColor: tema.bgElevated, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={fecharModal}
                disabled={salvando}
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
                  { backgroundColor: tema.accent, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={salvarPacote}
                disabled={salvando}
              >
                {salvando ? (
                  <ActivityIndicator color={tema.textOnAccent} />
                ) : (
                  <Text style={{ color: tema.textOnAccent, fontWeight: 'bold', fontSize: tema.fontSize(14) }}>
                    {pacoteEditando ? 'Salvar Alterações' : 'Salvar'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 18 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 15,
  },
  menuButton: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  tituloTopo: {
    fontWeight: 'bold',
    letterSpacing: 0.4,
    flex: 1,
    marginLeft: 12,
  },
  addButton: {
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lista: {},
  vazioTexto: {
    textAlign: 'center',
    marginTop: 36,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  cardInfo: {
    flex: 1,
  },
  cardTitulo: {
    fontWeight: 'bold',
  },
  cardDescricao: {
    marginTop: 4,
    lineHeight: 17,
  },
  cardPreco: {
    fontWeight: 'bold',
  },
  acoesColuna: {
    flexDirection: 'row',
    gap: 6,
  },
  acaoBtn: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
  },
  modalTitulo: {
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 16,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  inputMultiline: {
    textAlignVertical: 'top',
  },
  modalAcoesRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalBtnCancelar: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnSalvar: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});