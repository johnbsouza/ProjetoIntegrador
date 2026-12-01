import { Ionicons } from '@expo/vector-icons';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    where,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BotaoAcessibilidade from '../../components/BotaoAcessibilidade';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

let notifeeLib = null;
try {
  const mod = require('@notifee/react-native');
  notifeeLib = mod?.default || mod;
} catch {
  notifeeLib = null;
}

export default function AdminNotificacoesScreen() {
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [grupoDestino, setGrupoDestino] = useState('clientes');
  const [destinatarioId, setDestinatarioId] = useState('todos');
  const [listaDestinatarios, setListaDestinatarios] = useState([]);
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(false);

  const [titulo, setTitulo] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [imagemUrl, setImagemUrl] = useState('');
  const [enviando, setEnviando] = useState(false);

  const [historico, setHistorico] = useState([]);
  const [carregandoHistorico, setCarregandoHistorico] = useState(true);

  useEffect(() => {
    carregarUsuariosPorGrupo(grupoDestino);
    setDestinatarioId('todos');
  }, [grupoDestino]);

  useEffect(() => {
    const q = query(
      collection(db, 'notificacoes'),
      orderBy('criadoEm', 'desc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const itens = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        }));
        setHistorico(itens);
        setCarregandoHistorico(false);
      },
      (error) => {
        console.error('Erro ao carregar histórico de notificações:', error);
        setCarregandoHistorico(false);
      }
    );

    return () => unsubscribe();
  }, []);

  async function carregarUsuariosPorGrupo(grupo) {
    setCarregandoUsuarios(true);
    try {
      const nivelBusca = grupo === 'profissionais' ? 'profissional' : 'cliente';
      const q = query(
        collection(db, 'usuarios'),
        where('nivelAcesso', '==', nivelBusca)
      );
      const snapshot = await getDocs(q);
      const usuarios = snapshot.docs.map((documento) => ({
        id: documento.id,
        nome: documento.data()?.nome || documento.data()?.email || 'Sem nome',
        email: documento.data()?.email || '',
      }));
      setListaDestinatarios(usuarios);
    } catch (error) {
      console.error('Erro ao buscar destinatários:', error);
      setListaDestinatarios([]);
    } finally {
      setCarregandoUsuarios(false);
    }
  }

  async function exibirPreviewNotifee(tituloAviso, corpoAviso, urlImagem) {
    if (!notifeeLib || typeof notifeeLib.requestPermission !== 'function') {
      return;
    }

    try {
      await notifeeLib.requestPermission();
      const channelId = await notifeeLib.createChannel({
        id: 'lirium_comunicados',
        name: 'Comunicados Lirium',
        importance: notifeeLib.AndroidImportance?.HIGH ?? 4,
      });

      const configNotificacao = {
        title: tituloAviso,
        body: corpoAviso,
        android: {
          channelId,
          smallIcon: 'ic_launcher',
          pressAction: { id: 'default' },
        },
      };

      if (
        urlImagem &&
        urlImagem.trim().startsWith('http') &&
        notifeeLib.AndroidStyle?.BIGPICTURE
      ) {
        configNotificacao.android.style = {
          type: notifeeLib.AndroidStyle.BIGPICTURE,
          picture: urlImagem.trim(),
        };
      }

      await notifeeLib.displayNotification(configNotificacao);
    } catch (error) {
      console.warn('Prévia local Notifee indisponível:', error);
    }
  }

  async function handleDispararNotificacao() {
    if (!titulo.trim() || !mensagem.trim()) {
      Alert.alert('Campos obrigatórios', 'Preencha o título e a mensagem do aviso.');
      return;
    }

    setEnviando(true);
    try {
      const destinatarioSelecionado =
        destinatarioId === 'todos'
          ? null
          : listaDestinatarios.find((u) => u.id === destinatarioId);

      await addDoc(collection(db, 'notificacoes'), {
        titulo: titulo.trim(),
        mensagem: mensagem.trim(),
        imagemUrl: imagemUrl.trim() || null,
        destinatarioGrupo: grupoDestino,
        destinatarioId: destinatarioId,
        destinatarioNome:
          destinatarioId === 'todos'
            ? grupoDestino === 'profissionais'
              ? 'Todos os Profissionais'
              : 'Todos os Clientes'
            : destinatarioSelecionado?.nome || 'Individual',
        remetenteUid: auth.currentUser?.uid || null,
        lidaPor: [],
        criadoEm: serverTimestamp(),
      });

      await exibirPreviewNotifee(titulo.trim(), mensagem.trim(), imagemUrl);

      setTitulo('');
      setMensagem('');
      setImagemUrl('');
      Alert.alert('Sucesso', 'Notificação disparada com sucesso!');
    } catch (error) {
      console.error('Erro ao disparar notificação:', error);
      Alert.alert('Erro', 'Não foi possível enviar a notificação.');
    } finally {
      setEnviando(false);
    }
  }

  function confirmarExclusao(id) {
    Alert.alert(
      'Remover aviso',
      'Deseja apagar este comunicado do histórico?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'notificacoes', id));
            } catch (error) {
              console.error('Erro ao apagar notificação:', error);
              Alert.alert('Erro', 'Não foi possível remover o comunicado.');
            }
          },
        },
      ]
    );
  }

  function formatarData(timestamp) {
    if (!timestamp?.toDate) return 'Agora mesmo';
    const data = timestamp.toDate();
    return data.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={[styles.pageTitle, { color: accent }]}>Disparar Notificações</Text>
            <Text style={styles.pageSubtitle}>
              Envie avisos segmentados para clientes ou equipe do Lirium
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: cardBg }]}>
            <Text style={styles.sectionLabel}>1. Público-alvo</Text>
            <View style={styles.segmentContainer}>
              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  grupoDestino === 'clientes' && { backgroundColor: accent },
                ]}
                onPress={() => setGrupoDestino('clientes')}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="people-outline"
                  size={18}
                  color={grupoDestino === 'clientes' ? '#1E201E' : '#D1D1D1'}
                />
                <Text
                  style={[
                    styles.segmentText,
                    grupoDestino === 'clientes' && styles.segmentTextActive,
                  ]}
                >
                  Clientes
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentButton,
                  grupoDestino === 'profissionais' && { backgroundColor: accent },
                ]}
                onPress={() => setGrupoDestino('profissionais')}
                activeOpacity={0.85}
              >
                <Ionicons
                  name="briefcase-outline"
                  size={18}
                  color={grupoDestino === 'profissionais' ? '#1E201E' : '#D1D1D1'}
                />
                <Text
                  style={[
                    styles.segmentText,
                    grupoDestino === 'profissionais' && styles.segmentTextActive,
                  ]}
                >
                  Funcionários
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>2. Destinatário</Text>
            {carregandoUsuarios ? (
              <ActivityIndicator color={accent} style={{ marginVertical: 10 }} />
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                <TouchableOpacity
                  style={[
                    styles.chip,
                    destinatarioId === 'todos' && {
                      backgroundColor: accent,
                      borderColor: accent,
                    },
                  ]}
                  onPress={() => setDestinatarioId('todos')}
                >
                  <Text
                    style={[
                      styles.chipText,
                      destinatarioId === 'todos' && styles.chipTextActive,
                    ]}
                  >
                    {grupoDestino === 'profissionais'
                      ? 'Todos os Funcionários'
                      : 'Todos os Clientes'}
                  </Text>
                </TouchableOpacity>

                {listaDestinatarios.map((usuario) => {
                  const selecionado = destinatarioId === usuario.id;
                  return (
                    <TouchableOpacity
                      key={usuario.id}
                      style={[
                        styles.chip,
                        selecionado && {
                          backgroundColor: accent,
                          borderColor: accent,
                        },
                      ]}
                      onPress={() => setDestinatarioId(usuario.id)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selecionado && styles.chipTextActive,
                        ]}
                      >
                        {usuario.nome}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <Text style={styles.sectionLabel}>3. Conteúdo do Aviso</Text>
            <TextInput
              style={styles.input}
              placeholder={
                grupoDestino === 'profissionais'
                  ? 'Título (ex: Reunião de alinhamento)'
                  : 'Título (ex: Promoção de Nail Art)'
              }
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={titulo}
              onChangeText={setTitulo}
            />

            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Escreva a mensagem completa..."
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={mensagem}
              onChangeText={setMensagem}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <TextInput
              style={styles.input}
              placeholder="URL de imagem opcional (https://...)"
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={imagemUrl}
              onChangeText={setImagemUrl}
              autoCapitalize="none"
              keyboardType="url"
            />

            <TouchableOpacity
              style={[
                styles.sendButton,
                { backgroundColor: accent },
                enviando && { opacity: 0.7 },
              ]}
              onPress={handleDispararNotificacao}
              disabled={enviando}
              activeOpacity={0.85}
            >
              {enviando ? (
                <ActivityIndicator color="#1E201E" />
              ) : (
                <>
                  <Ionicons name="send" size={18} color="#1E201E" />
                  <Text style={styles.sendButtonText}>
                    {grupoDestino === 'profissionais'
                      ? 'Enviar para Funcionários'
                      : 'Enviar para Clientes'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.historyHeader}>
            <Text style={styles.historyTitle}>Últimos Avisos Disparados</Text>
          </View>

          {carregandoHistorico ? (
            <ActivityIndicator color={accent} style={{ marginTop: 16 }} />
          ) : historico.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: cardBg }]}>
              <Ionicons name="notifications-off-outline" size={32} color="#8E8E93" />
              <Text style={styles.emptyText}>Nenhuma notificação enviada ainda.</Text>
            </View>
          ) : (
            historico.map((item) => {
              const isProfissional = item.destinatarioGrupo === 'profissionais';
              return (
                <View key={item.id} style={[styles.historyCard, { backgroundColor: cardBg }]}>
                  <View style={styles.historyCardTop}>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: isProfissional
                            ? 'rgba(130, 177, 255, 0.18)'
                            : 'rgba(255, 152, 185, 0.18)',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          { color: isProfissional ? '#82B1FF' : accent },
                        ]}
                      >
                        {isProfissional ? 'FUNCIONÁRIOS' : 'CLIENTES'} •{' '}
                        {item.destinatarioNome || 'Todos'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => confirmarExclusao(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="trash-outline" size={18} color="#FF6B6B" />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.historyItemTitle}>{item.titulo}</Text>
                  <Text style={styles.historyItemBody}>{item.mensagem}</Text>
                  <Text style={styles.historyDate}>{formatarData(item.criadoEm)}</Text>
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <BotaoAcessibilidade />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 90,
  },
  header: {
    marginBottom: 18,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  pageSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.65)',
    marginTop: 4,
  },
  card: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 24,
  },
  sectionLabel: {
    color: '#D1D1D1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
    marginTop: 4,
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: '#1E201E',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
    gap: 6,
  },
  segmentButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 11,
    gap: 8,
  },
  segmentText: {
    color: '#D1D1D1',
    fontSize: 14,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  chipsRow: {
    gap: 8,
    paddingBottom: 14,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#383B38',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  chipText: {
    color: '#E0E0E0',
    fontSize: 13,
  },
  chipTextActive: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  input: {
    backgroundColor: '#383B38',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  textArea: {
    minHeight: 96,
  },
  sendButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: 14,
    gap: 8,
    marginTop: 4,
  },
  sendButtonText: {
    color: '#1E201E',
    fontSize: 15,
    fontWeight: 'bold',
  },
  historyHeader: {
    marginBottom: 12,
  },
  historyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptyCard: {
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: '#8E8E93',
    fontSize: 14,
  },
  historyCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  historyCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  historyItemTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  historyItemBody: {
    color: '#D1D1D1',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 8,
  },
  historyDate: {
    color: '#8E8E93',
    fontSize: 11,
  },
});