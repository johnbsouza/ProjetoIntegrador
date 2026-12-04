import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useNavigation } from 'expo-router';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BotaoAcessibilidade from '../../components/BotaoAcessibilidade';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import { enviarPushRemotoParaDestinatarios } from '../../services/pushLirium';
import {
  formatarDataChave,
  normalizarTexto,
  parseDataChave,
} from '../../utils/agendaLirium';

export default function AdminNotificacoesScreen() {
  const navigation = useNavigation();
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [usuarios, setUsuarios] = useState([]);
  const [notificacoes, setNotificacoes] = useState([]);
  const [carregando, setCarregando] = useState(true);

  const [publicoAlvo, setPublicoAlvo] = useState('clientes');
  const [destinatarioId, setDestinatarioId] = useState('todos');
  const [modalDestinatarioAberto, setModalDestinatarioAberto] = useState(false);

  const [titulo, setTitulo] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [imagemSelecionada, setImagemSelecionada] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const unsubUsuarios = onSnapshot(query(collection(db, 'usuarios')), (snap) => {
      setUsuarios(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    const unsubNotificacoes = onSnapshot(
      query(collection(db, 'notificacoes')),
      (snap) => {
        const lista = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            const segA = a.criadoEm?.seconds || 0;
            const segB = b.criadoEm?.seconds || 0;
            if (segB !== segA) return segB - segA;
            return String(b.data || '').localeCompare(String(a.data || ''));
          });
        setNotificacoes(lista);
        setCarregando(false);
      },
      () => setCarregando(false)
    );

    return () => {
      unsubUsuarios();
      unsubNotificacoes();
    };
  }, []);

  const listaDestinatarios = useMemo(() => {
    return usuarios
      .filter((u) => {
        const nivel = normalizarTexto(u.nivelAcesso || u.cargo || u.role);
        if (publicoAlvo === 'funcionarios') {
          return nivel === 'profissional' || nivel === 'funcionario';
        }
        return nivel === 'cliente' || (!nivel && u.email);
      })
      .sort((a, b) =>
        String(a.nome || a.email || '').localeCompare(String(b.nome || b.email || ''))
      );
  }, [usuarios, publicoAlvo]);

  const destinatarioSelecionadoObj = useMemo(
    () => listaDestinatarios.find((u) => u.id === destinatarioId) || null,
    [listaDestinatarios, destinatarioId]
  );

  function selecionarPublico(novoPublico) {
    setPublicoAlvo(novoPublico);
    setDestinatarioId('todos');
  }

  async function escolherImagemGaleria() {
    try {
      const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissao.granted) {
        Alert.alert(
          'Permissão necessária',
          'Permita o acesso à galeria do celular para anexar uma imagem.'
        );
        return;
      }

      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.45,
        base64: true,
      });

      if (!resultado.canceled && resultado.assets?.[0]) {
        const asset = resultado.assets[0];
        if (asset.base64) {
          const mime = asset.mimeType || 'image/jpeg';
          setImagemSelecionada(`data:${mime};base64,${asset.base64}`);
        } else if (asset.uri) {
          setImagemSelecionada(asset.uri);
        }
      }
    } catch (erro) {
      console.error('Erro ao selecionar imagem:', erro);
      Alert.alert('Erro', 'Não foi possível abrir a galeria de imagens.');
    }
  }

  async function dispararNotificacao() {
    if (!titulo.trim() || !mensagem.trim()) {
      Alert.alert('Atenção', 'Preencha o título e a mensagem do aviso.');
      return;
    }

    setEnviando(true);
    try {
      const isTodos = destinatarioId === 'todos' || !destinatarioSelecionadoObj;
      const labelTodos =
        publicoAlvo === 'funcionarios' ? 'Toda a Equipe' : 'Todos os Clientes';

      const docRef = await addDoc(collection(db, 'notificacoes'), {
        titulo: titulo.trim(),
        mensagem: mensagem.trim(),
        imagemUrl: imagemSelecionada || null,
        publicoAlvo,
        destinatarioId: isTodos ? 'todos' : destinatarioSelecionadoObj.id,
        destinatarioUid: isTodos
          ? null
          : destinatarioSelecionadoObj.uid || destinatarioSelecionadoObj.id,
        destinatarioEmail: isTodos ? null : destinatarioSelecionadoObj.email || null,
        destinatarioNome: isTodos
          ? labelTodos
          : destinatarioSelecionadoObj.nome ||
            destinatarioSelecionadoObj.email ||
            'Usuário',
        lidaPor: [],
        data: formatarDataChave(new Date()),
        criadoEm: serverTimestamp(),
      });

      const tokensDestino = isTodos
        ? listaDestinatarios.map((u) => u.expoPushToken).filter(Boolean)
        : [destinatarioSelecionadoObj.expoPushToken].filter(Boolean);

      await enviarPushRemotoParaDestinatarios({
        tokens: tokensDestino,
        titulo: titulo.trim(),
        mensagem: mensagem.trim(),
        dadosExtras: { notificacaoId: docRef.id },
      });

      setTitulo('');
      setMensagem('');
      setImagemSelecionada(null);
      Alert.alert('Sucesso', 'Notificação enviada com sucesso.');
    } catch (erro) {
      console.error('Erro ao disparar notificação:', erro);
      Alert.alert(
        'Erro',
        'Não foi possível enviar a notificação. Tente escolher uma imagem menor.'
      );
    } finally {
      setEnviando(false);
    }
  }

  function confirmarExclusao(item) {
    Alert.alert(
      'Remover Aviso',
      `Deseja remover "${item.titulo}" do histórico de avisos?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'notificacoes', item.id));
            } catch (erro) {
              console.error('Erro ao excluir notificação:', erro);
            }
          },
        },
      ]
    );
  }

  function formatarDataExibicao(item) {
    if (item?.criadoEm?.toDate) {
      const dt = item.criadoEm.toDate();
      return dt.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    const dt = parseDataChave(item?.data);
    if (!dt) return 'Agora';
    return dt.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  const labelTodosAtual =
    publicoAlvo === 'funcionarios'
      ? `Toda a Equipe (${listaDestinatarios.length})`
      : `Todos os Clientes (${listaDestinatarios.length})`;

  const labelBotaoEnvio =
    destinatarioId === 'todos'
      ? publicoAlvo === 'funcionarios'
        ? 'Enviar para Toda a Equipe'
        : 'Enviar para Todos os Clientes'
      : `Enviar para ${
          destinatarioSelecionadoObj?.nome?.split(' ')[0] || 'Destinatário'
        }`;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['top', 'bottom']}>
      <View style={styles.appBar}>
        <TouchableOpacity
          style={styles.menuBtn}
          onPress={() => navigation.openDrawer()}
          activeOpacity={0.8}
        >
          <Ionicons name="menu" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.appBarTitle, { color: accent }]}>Disparar Notificações</Text>
        <View style={styles.menuBtnPlaceholder} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.subtitle}>
            Envie avisos segmentados para clientes ou equipe do Lirium
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: cardBg }]}>
          <Text style={styles.sectionLabel}>1. Público-alvo</Text>
          <View style={styles.segmentBar}>
            <TouchableOpacity
              style={[
                styles.segmentBtn,
                publicoAlvo === 'clientes' && { backgroundColor: accent },
              ]}
              onPress={() => selecionarPublico('clientes')}
              activeOpacity={0.85}
            >
              <Ionicons
                name="people-outline"
                size={17}
                color={publicoAlvo === 'clientes' ? '#1E201E' : '#D1D1D1'}
              />
              <Text
                style={[
                  styles.segmentText,
                  publicoAlvo === 'clientes' && styles.segmentTextActive,
                ]}
              >
                Clientes
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.segmentBtn,
                publicoAlvo === 'funcionarios' && { backgroundColor: accent },
              ]}
              onPress={() => selecionarPublico('funcionarios')}
              activeOpacity={0.85}
            >
              <Ionicons
                name="briefcase-outline"
                size={17}
                color={publicoAlvo === 'funcionarios' ? '#1E201E' : '#D1D1D1'}
              />
              <Text
                style={[
                  styles.segmentText,
                  publicoAlvo === 'funcionarios' && styles.segmentTextActive,
                ]}
              >
                Funcionários
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionLabel}>2. Destinatário</Text>
          <TouchableOpacity
            style={styles.selectBox}
            onPress={() => setModalDestinatarioAberto(true)}
            activeOpacity={0.85}
          >
            <View style={styles.selectLeft}>
              <Ionicons
                name={destinatarioId === 'todos' ? 'people-circle-outline' : 'person-outline'}
                size={19}
                color={accent}
              />
              <Text numberOfLines={1} style={styles.selectValue}>
                {destinatarioId === 'todos'
                  ? labelTodosAtual
                  : destinatarioSelecionadoObj?.nome ||
                    destinatarioSelecionadoObj?.email ||
                    'Selecionar'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={20} color="#BDBDBD" />
          </TouchableOpacity>

          <Text style={styles.sectionLabel}>3. Conteúdo do Aviso</Text>
          <TextInput
            style={styles.input}
            placeholder="Título (ex: Reunião de alinhamento)"
            placeholderTextColor="#8E8E93"
            value={titulo}
            onChangeText={setTitulo}
          />

          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Escreva a mensagem completa..."
            placeholderTextColor="#8E8E93"
            multiline
            textAlignVertical="top"
            value={mensagem}
            onChangeText={setMensagem}
          />

          <Text style={styles.sectionLabel}>4. Imagem (Opcional)</Text>
          {!imagemSelecionada ? (
            <TouchableOpacity
              style={styles.imagePickerBtn}
              onPress={escolherImagemGaleria}
              activeOpacity={0.85}
            >
              <Ionicons name="image-outline" size={20} color={accent} />
              <Text style={styles.imagePickerText}>
                Escolher imagem da galeria do celular
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.previewContainer}>
              <Image
                source={{ uri: imagemSelecionada }}
                style={styles.previewImage}
                resizeMode="cover"
              />
              <View style={styles.previewActions}>
                <TouchableOpacity
                  style={styles.previewActionBtn}
                  onPress={escolherImagemGaleria}
                >
                  <Ionicons name="swap-horizontal" size={16} color="#FFFFFF" />
                  <Text style={styles.previewActionText}>Trocar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.previewActionBtn, styles.previewRemoveBtn]}
                  onPress={() => setImagemSelecionada(null)}
                >
                  <Ionicons name="trash-outline" size={16} color="#FF8A80" />
                  <Text style={[styles.previewActionText, { color: '#FF8A80' }]}>
                    Remover
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[styles.sendBtn, { backgroundColor: accent }]}
            onPress={dispararNotificacao}
            disabled={enviando}
            activeOpacity={0.85}
          >
            {enviando ? (
              <ActivityIndicator color="#1E201E" />
            ) : (
              <>
                <Ionicons name="send" size={17} color="#1E201E" />
                <Text style={styles.sendBtnText}>{labelBotaoEnvio}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>Últimos Avisos Disparados</Text>
          <Text style={styles.listCount}>{notificacoes.length} envio(s)</Text>
        </View>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 24 }} />
        ) : notificacoes.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: cardBg }]}>
            <Ionicons name="notifications-off-outline" size={34} color="#8E8E93" />
            <Text style={styles.emptyText}>Nenhuma notificação enviada ainda.</Text>
          </View>
        ) : (
          notificacoes.map((item) => {
            const isEquipe = item.publicoAlvo === 'funcionarios';
            return (
              <View key={item.id} style={[styles.itemCard, { backgroundColor: cardBg }]}>
                <View style={styles.itemTop}>
                  <View
                    style={[
                      styles.audienceBadge,
                      isEquipe ? styles.badgeEquipe : styles.badgeClientes,
                    ]}
                  >
                    <Text
                      style={[
                        styles.audienceBadgeText,
                        { color: isEquipe ? '#FFB74D' : accent },
                      ]}
                    >
                      {isEquipe ? 'EQUIPE' : 'CLIENTES'} • {item.destinatarioNome || 'Todos'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() => confirmarExclusao(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="trash-outline" size={17} color="#FF8A80" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.itemTitle}>{item.titulo}</Text>
                <Text style={styles.itemMsg}>{item.mensagem}</Text>

                {!!item.imagemUrl && (
                  <Image
                    source={{ uri: item.imagemUrl }}
                    style={styles.itemImage}
                    resizeMode="cover"
                  />
                )}

                <Text style={styles.itemDate}>{formatarDataExibicao(item)}</Text>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={modalDestinatarioAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalDestinatarioAberto(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setModalDestinatarioAberto(false)}
        >
          <Pressable
            style={[styles.modalCard, { backgroundColor: cardBg }]}
            onPress={() => {}}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: accent }]}>
                Selecionar Destinatário
              </Text>
              <TouchableOpacity onPress={() => setModalDestinatarioAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.optionRow,
                  destinatarioId === 'todos' && {
                    borderColor: accent,
                    backgroundColor: 'rgba(255, 152, 185, 0.14)',
                  },
                ]}
                onPress={() => {
                  setDestinatarioId('todos');
                  setModalDestinatarioAberto(false);
                }}
              >
                <Text
                  style={[
                    styles.optionText,
                    destinatarioId === 'todos' && {
                      color: accent,
                      fontWeight: 'bold',
                    },
                  ]}
                >
                  {labelTodosAtual}
                </Text>
                {destinatarioId === 'todos' && (
                  <Ionicons name="checkmark-circle" size={20} color={accent} />
                )}
              </TouchableOpacity>

              {listaDestinatarios.map((pessoa) => {
                const ativo = destinatarioId === pessoa.id;
                return (
                  <TouchableOpacity
                    key={pessoa.id}
                    style={[
                      styles.optionRow,
                      ativo && {
                        borderColor: accent,
                        backgroundColor: 'rgba(255, 152, 185, 0.14)',
                      },
                    ]}
                    onPress={() => {
                      setDestinatarioId(pessoa.id);
                      setModalDestinatarioAberto(false);
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.optionText,
                          ativo && { color: accent, fontWeight: 'bold' },
                        ]}
                      >
                        {pessoa.nome || pessoa.email || 'Usuário'}
                      </Text>
                      {!!pessoa.email && (
                        <Text numberOfLines={1} style={styles.optionSub}>
                          {pessoa.email}
                        </Text>
                      )}
                    </View>
                    {ativo && (
                      <Ionicons name="checkmark-circle" size={20} color={accent} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <BotaoAcessibilidade />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#2B2E2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtnPlaceholder: {
    width: 38,
    height: 38,
  },
  appBarTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 96,
  },
  header: {
    marginBottom: 14,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    textAlign: 'center',
  },
  card: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 18,
  },
  sectionLabel: {
    color: '#D8D8D8',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
    marginBottom: 8,
  },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: '#1E201E',
    borderRadius: 14,
    padding: 4,
    marginBottom: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: 10,
  },
  segmentText: {
    color: '#D1D1D1',
    fontSize: 13,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#383B38',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 8,
  },
  selectLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  selectValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  input: {
    backgroundColor: '#383B38',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 10,
  },
  textArea: {
    minHeight: 96,
    paddingTop: 12,
  },
  imagePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#383B38',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 152, 185, 0.45)',
    marginBottom: 12,
  },
  imagePickerText: {
    color: '#E0E0E0',
    fontSize: 13,
    fontWeight: '600',
  },
  previewContainer: {
    backgroundColor: '#1E201E',
    borderRadius: 14,
    padding: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  previewImage: {
    width: '100%',
    height: 150,
    borderRadius: 10,
  },
  previewActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 8,
  },
  previewActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#383B38',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  previewRemoveBtn: {
    backgroundColor: 'rgba(255, 107, 107, 0.16)',
  },
  previewActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 4,
  },
  sendBtnText: {
    color: '#1E201E',
    fontSize: 14,
    fontWeight: 'bold',
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  listTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  listCount: {
    color: '#9E9E9E',
    fontSize: 12,
  },
  emptyBox: {
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  emptyText: {
    color: '#9E9E9E',
    fontSize: 13,
    textAlign: 'center',
  },
  itemCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  audienceBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 1,
  },
  badgeClientes: {
    backgroundColor: 'rgba(255, 152, 185, 0.16)',
  },
  badgeEquipe: {
    backgroundColor: 'rgba(255, 183, 77, 0.16)',
  },
  audienceBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  itemTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  itemMsg: {
    color: '#D1D1D1',
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  itemImage: {
    width: '100%',
    height: 140,
    borderRadius: 10,
    marginTop: 10,
  },
  itemDate: {
    color: '#8E8E93',
    fontSize: 11,
    marginTop: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#383B38',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    marginBottom: 8,
  },
  optionText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  optionSub: {
    color: '#B0B0B0',
    fontSize: 11,
    marginTop: 2,
  },
});