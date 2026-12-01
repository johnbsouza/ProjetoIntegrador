import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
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

const NIVEIS_ACESSO = ['cliente', 'profissional', 'recepcionista', 'admin'];

function obterFotoUsuario(dados) {
  return dados?.fotoPerfil || dados?.foto || dados?.avatar || dados?.photoURL || null;
}

export default function TelaGerenciarUsuariosAdmin() {
  const navigation = useNavigation();
  const router = useRouter();
  const { tema, config } = useAcessibilidade();

  const [usuarios, setUsuarios] = useState([]);
  const [busca, setBusca] = useState('');
  const [carregando, setCarregando] = useState(true);

  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [nivelSelecionado, setNivelSelecionado] = useState('cliente');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let unsubSnapshot = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }

      if (!user) {
        setUsuarios([]);
        setCarregando(false);
        return;
      }

      setCarregando(true);

      unsubSnapshot = onSnapshot(
        collection(db, 'usuarios'),
        (snapshot) => {
          const lista = snapshot.docs.map((item) => {
            const dados = item.data();
            return {
              id: item.id,
              ...dados,
              nomeExibicao: dados.nome || dados.displayName || dados.email || 'Usuário',
              emailExibicao: dados.email || '',
              nivelExibicao: dados.nivelAcesso || dados.role || dados.tipo || 'cliente',
              fotoExibicao: obterFotoUsuario(dados),
            };
          });
          setUsuarios(lista);
          setCarregando(false);
        },
        (erro) => {
          if (erro.code !== 'permission-denied') {
            console.error('Erro ao buscar usuários:', erro);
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

  function abrirModalAcesso(usuario) {
    setUsuarioEditando(usuario);
    setNivelSelecionado(String(usuario.nivelExibicao || 'cliente').toLowerCase());
  }

  async function salvarNivelAcesso() {
    if (!usuarioEditando) return;
    setSalvando(true);
    try {
      await updateDoc(doc(db, 'usuarios', usuarioEditando.id), {
        nivelAcesso: nivelSelecionado,
        atualizadoEm: serverTimestamp(),
      });
      setUsuarioEditando(null);
    } catch (error) {
      console.error('Erro ao atualizar nível de acesso:', error);
      Alert.alert('Erro', 'Não foi possível atualizar o perfil de acesso.');
    } finally {
      setSalvando(false);
    }
  }

  const usuariosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return usuarios;

    return usuarios.filter((u) => {
      return (
        String(u.nomeExibicao || '').toLowerCase().includes(termo) ||
        String(u.emailExibicao || '').toLowerCase().includes(termo) ||
        String(u.nivelExibicao || '').toLowerCase().includes(termo)
      );
    });
  }, [usuarios, busca]);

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
          style={[styles.tituloTopo, { color: tema.textPrimary, fontSize: tema.fontSize(20) }]}
        >
          Controle de Acessos
        </Text>
      </View>

      <View
        style={[
          styles.buscaBox,
          {
            backgroundColor: tema.bgSurface,
            borderColor: bordaPadrao,
            minHeight: Math.max(48, tema.minTouchHeight),
          },
        ]}
      >
        <Ionicons name="search-outline" size={19} color={tema.textMuted} accessible={false} />
        <TextInput
          style={[
            styles.buscaInput,
            { color: tema.textPrimary, fontSize: tema.fontSize(14) },
          ]}
          placeholder="Pesquisar por nome ou e-mail..."
          placeholderTextColor={tema.textMuted}
          value={busca}
          onChangeText={setBusca}
        />
        {Boolean(busca) && (
          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            onPress={() => setBusca('')}
          >
            <Ionicons name="close-circle" size={18} color={tema.textMuted} accessible={false} />
          </TouchableOpacity>
        )}
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={usuariosFiltrados}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 92 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Nenhum usuário encontrado.
            </Text>
          }
          renderItem={({ item }) => {
            const inicial = (item.nomeExibicao || 'U').charAt(0).toUpperCase();

            return (
              <View style={[styles.card, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
                <View
                  style={[
                    styles.avatarCirculo,
                    {
                      backgroundColor: tema.bgElevated,
                      borderColor: item.fotoExibicao ? tema.accent : bordaPadrao,
                    },
                  ]}
                >
                  {item.fotoExibicao ? (
                    <Image
                      source={{ uri: item.fotoExibicao }}
                      accessibilityLabel={`Foto de ${item.nomeExibicao}`}
                      style={styles.avatarImagem}
                    />
                  ) : (
                    <Text style={[styles.avatarInicial, { color: tema.accent, fontSize: tema.fontSize(17) }]}>
                      {inicial}
                    </Text>
                  )}
                </View>

                <View style={styles.infoColuna}>
                  <Text
                    numberOfLines={1}
                    style={[styles.nomeTxt, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}
                  >
                    {item.nomeExibicao}
                  </Text>
                  {Boolean(item.emailExibicao) && (
                    <Text
                      numberOfLines={1}
                      style={[styles.emailTxt, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}
                    >
                      {item.emailExibicao}
                    </Text>
                  )}
                  <Text style={[styles.perfilTxt, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
                    Perfil:{' '}
                    <Text style={{ color: tema.accent, fontWeight: '700' }}>
                      {item.nivelExibicao}
                    </Text>
                  </Text>
                </View>

                <TouchableOpacity
                  hitSlop={tema.hitSlopPadrao}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar acesso de ${item.nomeExibicao}`}
                  style={[
                    styles.editarBtn,
                    {
                      backgroundColor: tema.bgElevated,
                      borderColor: bordaPadrao,
                      minWidth: Math.max(44, tema.minTouchHeight),
                      minHeight: Math.max(44, tema.minTouchHeight),
                    },
                  ]}
                  onPress={() => abrirModalAcesso(item)}
                >
                  <Ionicons name="create-outline" size={20} color={tema.accent} accessible={false} />
                </TouchableOpacity>
              </View>
            );
          }}
        />
      )}

      <Modal
        visible={Boolean(usuarioEditando)}
        animationType="fade"
        transparent
        accessibilityViewIsModal
        onRequestClose={() => setUsuarioEditando(null)}
      >
        <View style={styles.modalFundo}>
          <View style={[styles.modalCard, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
            <Text style={[styles.modalTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(18) }]}>
              Perfil de Acesso
            </Text>
            {usuarioEditando && (
              <Text style={[styles.modalSub, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
                {usuarioEditando.nomeExibicao}
              </Text>
            )}

            <View style={styles.opcoesLista}>
              {NIVEIS_ACESSO.map((nivel) => {
                const selecionado = nivelSelecionado === nivel;
                return (
                  <TouchableOpacity
                    key={nivel}
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selecionado }}
                    style={[
                      styles.nivelBtn,
                      {
                        backgroundColor: selecionado ? tema.bgElevated : tema.bgPrimary,
                        borderColor: selecionado ? tema.accent : bordaPadrao,
                        minHeight: Math.max(44, tema.minTouchHeight),
                      },
                    ]}
                    onPress={() => setNivelSelecionado(nivel)}
                  >
                    <Text
                      style={{
                        color: selecionado ? tema.accent : tema.textPrimary,
                        fontWeight: '700',
                        fontSize: tema.fontSize(14),
                      }}
                    >
                      {nivel}
                    </Text>
                    {selecionado && (
                      <Ionicons name="checkmark-circle" size={18} color={tema.accent} accessible={false} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalAcoesRow}>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.btnCancelar,
                  { backgroundColor: tema.bgElevated, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={() => setUsuarioEditando(null)}
                disabled={salvando}
              >
                <Text style={{ color: tema.textPrimary, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                  Cancelar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.btnSalvar,
                  { backgroundColor: tema.accent, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={salvarNivelAcesso}
                disabled={salvando}
              >
                {salvando ? (
                  <ActivityIndicator size="small" color={tema.textOnAccent} />
                ) : (
                  <Text style={{ color: tema.textOnAccent, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                    Salvar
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
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 12 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  tituloTopo: { fontWeight: 'bold', letterSpacing: 0.3, marginLeft: 10 },
  buscaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  buscaInput: { flex: 1, paddingVertical: 11 },
  lista: {},
  vazioTexto: { textAlign: 'center', marginTop: 36 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  avatarCirculo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImagem: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  avatarInicial: { fontWeight: 'bold' },
  infoColuna: { flex: 1, gap: 2 },
  nomeTxt: { fontWeight: 'bold' },
  emailTxt: {},
  perfilTxt: { marginTop: 2 },
  editarBtn: {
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
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
  },
  modalTitulo: { fontWeight: 'bold', textAlign: 'center' },
  modalSub: { textAlign: 'center', marginTop: 4, marginBottom: 14 },
  opcoesLista: { gap: 8 },
  nivelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalAcoesRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  btnCancelar: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSalvar: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});