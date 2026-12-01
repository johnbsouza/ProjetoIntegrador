import { Ionicons } from '@expo/vector-icons';
import { onAuthStateChanged } from 'firebase/auth';
import {
    arrayUnion,
    collection,
    doc,
    onSnapshot,
    query,
    updateDoc,
    where,
} from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    ScrollView,
    StyleSheet,
    Text,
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

export default function ProfissionalNotificacoesScreen() {
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [uidAtual, setUidAtual] = useState(() => auth.currentUser?.uid || null);
  const [notificacoes, setNotificacoes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const notificadasLocalmente = useRef(new Set());

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setUidAtual(user?.uid || null);
      if (!user?.uid) {
        setNotificacoes([]);
        setCarregando(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (!uidAtual) {
      setCarregando(false);
      return;
    }

    setCarregando(true);

    const q = query(
      collection(db, 'notificacoes'),
      where('destinatarioGrupo', '==', 'profissionais')
    );

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const filtradas = snapshot.docs
          .map((documento) => ({
            id: documento.id,
            ...documento.data(),
          }))
          .filter(
            (item) =>
              item.destinatarioId === 'todos' || item.destinatarioId === uidAtual
          )
          .sort((a, b) => {
            const msA = a.criadoEm?.toMillis ? a.criadoEm.toMillis() : 0;
            const msB = b.criadoEm?.toMillis ? b.criadoEm.toMillis() : 0;
            return msB - msA;
          });

        setNotificacoes(filtradas);
        setCarregando(false);

        for (const aviso of filtradas) {
          const jaLida =
            Array.isArray(aviso.lidaPor) && aviso.lidaPor.includes(uidAtual);
          if (!jaLida && !notificadasLocalmente.current.has(aviso.id)) {
            notificadasLocalmente.current.add(aviso.id);
            await dispararNotificacaoLocal(aviso);
          }
        }
      },
      (error) => {
        console.error('Erro ao ouvir notificações do profissional:', error);
        setCarregando(false);
      }
    );

    return () => unsubscribe();
  }, [uidAtual]);

  async function dispararNotificacaoLocal(aviso) {
    if (!notifeeLib || typeof notifeeLib.requestPermission !== 'function') {
      return;
    }

    try {
      await notifeeLib.requestPermission();
      const channelId = await notifeeLib.createChannel({
        id: 'lirium_equipe',
        name: 'Avisos da Equipe Lirium',
        importance: notifeeLib.AndroidImportance?.HIGH ?? 4,
      });

      const config = {
        title: aviso.titulo,
        body: aviso.mensagem,
        android: {
          channelId,
          smallIcon: 'ic_launcher',
          pressAction: { id: 'default' },
        },
      };

      if (aviso.imagemUrl && notifeeLib.AndroidStyle?.BIGPICTURE) {
        config.android.style = {
          type: notifeeLib.AndroidStyle.BIGPICTURE,
          picture: aviso.imagemUrl,
        };
      }

      await notifeeLib.displayNotification(config);
    } catch (error) {
      console.warn('Não foi possível exibir alerta local:', error);
    }
  }

  async function marcarComoLida(aviso) {
    if (!uidAtual) return;
    const jaLida =
      Array.isArray(aviso.lidaPor) && aviso.lidaPor.includes(uidAtual);
    if (jaLida) return;

    try {
      await updateDoc(doc(db, 'notificacoes', aviso.id), {
        lidaPor: arrayUnion(uidAtual),
      });
    } catch (error) {
      console.error('Erro ao marcar notificação como lida:', error);
    }
  }

  async function marcarTodasComoLidas() {
    if (!uidAtual) return;
    const naoLidas = notificacoes.filter(
      (item) => !Array.isArray(item.lidaPor) || !item.lidaPor.includes(uidAtual)
    );

    await Promise.all(
      naoLidas.map((item) =>
        updateDoc(doc(db, 'notificacoes', item.id), {
          lidaPor: arrayUnion(uidAtual),
        })
      )
    );
  }

  function formatarData(timestamp) {
    if (!timestamp?.toDate) return 'Recente';
    const data = timestamp.toDate();
    return data.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const totalNaoLidas = notificacoes.filter(
    (item) => !Array.isArray(item.lidaPor) || !item.lidaPor.includes(uidAtual)
  ).length;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.pageTitle, { color: accent }]}>Avisos da Administração</Text>
            <Text style={styles.pageSubtitle}>
              {totalNaoLidas > 0
                ? `${totalNaoLidas} aviso(s) não lido(s)`
                : 'Todos os avisos foram lidos'}
            </Text>
          </View>

          {totalNaoLidas > 0 && (
            <TouchableOpacity
              style={[styles.markAllBtn, { borderColor: accent }]}
              onPress={marcarTodasComoLidas}
            >
              <Text style={[styles.markAllText, { color: accent }]}>Ler todas</Text>
            </TouchableOpacity>
          )}
        </View>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 40 }} />
        ) : notificacoes.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: cardBg }]}>
            <Ionicons name="notifications-outline" size={40} color="#8E8E93" />
            <Text style={styles.emptyTitle}>Nenhum aviso no momento</Text>
            <Text style={styles.emptySubtitle}>
              Comunicados da administração aparecerão aqui automaticamente.
            </Text>
          </View>
        ) : (
          notificacoes.map((item) => {
            const lida =
              Array.isArray(item.lidaPor) && item.lidaPor.includes(uidAtual);

            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.card,
                  { backgroundColor: cardBg },
                  !lida && { borderColor: accent, borderWidth: 1.2 },
                ]}
                onPress={() => marcarComoLida(item)}
                activeOpacity={0.85}
              >
                <View style={styles.cardTop}>
                  <View style={styles.statusRow}>
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: lida ? '#6E6E6E' : accent },
                      ]}
                    />
                    <Text style={styles.scopeText}>
                      {item.destinatarioId === 'todos'
                        ? 'Comunicado Geral'
                        : 'Mensagem Direta'}
                    </Text>
                  </View>

                  <Text style={styles.dateText}>{formatarData(item.criadoEm)}</Text>
                </View>

                <Text style={styles.cardTitle}>{item.titulo}</Text>
                <Text style={styles.cardBody}>{item.mensagem}</Text>

                {item.imagemUrl ? (
                  <Image
                    source={{ uri: item.imagemUrl }}
                    style={styles.cardImage}
                    resizeMode="cover"
                  />
                ) : null}

                {!lida && (
                  <Text style={[styles.tapHint, { color: accent }]}>
                    Toque para marcar como lida
                  </Text>
                )}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    gap: 12,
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
  markAllBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  emptyCard: {
    borderRadius: 20,
    padding: 36,
    alignItems: 'center',
    marginTop: 20,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 12,
  },
  emptySubtitle: {
    color: '#8E8E93',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
  card: {
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  scopeText: {
    color: '#B0B0B0',
    fontSize: 11,
    fontWeight: '600',
  },
  dateText: {
    color: '#8E8E93',
    fontSize: 11,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  cardBody: {
    color: '#D8D8D8',
    fontSize: 14,
    lineHeight: 20,
  },
  cardImage: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    marginTop: 12,
  },
  tapHint: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 10,
  },
});