import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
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
import { notificacaoPertenceAoUsuario } from '../../services/pushLirium';
import { normalizarTexto, parseDataChave } from '../../utils/agendaLirium';

export default function ProfissionalNotificacoesScreen() {
  const navigation = useNavigation();
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [usuarioAuth, setUsuarioAuth] = useState(() => auth.currentUser);
  const [perfilProfissional, setPerfilProfissional] = useState(null);
  const [todasNotificacoes, setTodasNotificacoes] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!usuarioAuth) return;

    const unsub = onSnapshot(query(collection(db, 'usuarios')), (snap) => {
      const emailAuth = normalizarTexto(usuarioAuth.email);
      const encontrado = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .find(
          (u) =>
            u.id === usuarioAuth.uid ||
            u.uid === usuarioAuth.uid ||
            u.userId === usuarioAuth.uid ||
            (emailAuth && normalizarTexto(u.email) === emailAuth)
        );
      setPerfilProfissional(encontrado || null);
    });

    return () => unsub();
  }, [usuarioAuth]);

  useEffect(() => {
    const unsub = onSnapshot(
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
        setTodasNotificacoes(lista);
        setCarregando(false);
      },
      () => setCarregando(false)
    );

    return () => unsub();
  }, []);

  const contextoProfissional = useMemo(() => {
    if (!usuarioAuth) return null;
    return {
      uid: usuarioAuth.uid,
      docId: perfilProfissional?.id || usuarioAuth.uid,
      ids: [
        usuarioAuth.uid,
        perfilProfissional?.id,
        perfilProfissional?.uid,
        perfilProfissional?.userId,
      ].filter(Boolean),
      email: usuarioAuth.email || perfilProfissional?.email || null,
      nivelAcesso: 'profissional',
    };
  }, [usuarioAuth, perfilProfissional]);

  const minhasNotificacoes = useMemo(() => {
    if (!contextoProfissional) return [];
    return todasNotificacoes.filter((item) =>
      notificacaoPertenceAoUsuario(item, contextoProfissional)
    );
  }, [todasNotificacoes, contextoProfissional]);

  async function marcarComoLida(item) {
    if (!usuarioAuth?.uid) return;
    const lidas = Array.isArray(item.lidaPor) ? item.lidaPor : [];
    if (lidas.includes(usuarioAuth.uid)) return;

    try {
      await updateDoc(doc(db, 'notificacoes', item.id), {
        lidaPor: arrayUnion(usuarioAuth.uid),
      });
    } catch (erro) {
      console.log('Erro ao marcar notificação como lida:', erro?.message || erro);
    }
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
    if (!dt) return 'Recente';
    return dt.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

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
        <Text style={[styles.appBarTitle, { color: accent }]}>Avisos da Equipe</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 30 }} />
        ) : minhasNotificacoes.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: cardBg }]}>
            <Ionicons name="notifications-off-outline" size={36} color="#8E8E93" />
            <Text style={styles.emptyText}>Nenhum aviso recebido até o momento.</Text>
          </View>
        ) : (
          minhasNotificacoes.map((item) => {
            const lidas = Array.isArray(item.lidaPor) ? item.lidaPor : [];
            const jaLida = usuarioAuth?.uid && lidas.includes(usuarioAuth.uid);

            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.itemCard,
                  { backgroundColor: cardBg },
                  !jaLida && { borderColor: accent },
                ]}
                onPress={() => marcarComoLida(item)}
                activeOpacity={0.85}
              >
                <View style={styles.itemTop}>
                  <View style={styles.badge}>
                    <Text style={[styles.badgeText, { color: accent }]}>
                      {item.destinatarioId === 'todos' ? 'EQUIPE GERAL' : 'AVISO DIRETO'}
                    </Text>
                  </View>
                  {!jaLida && <View style={[styles.unreadDot, { backgroundColor: accent }]} />}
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
  appBarTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 96,
  },
  emptyBox: {
    borderRadius: 18,
    padding: 32,
    alignItems: 'center',
    gap: 10,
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
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  badge: {
    backgroundColor: 'rgba(255, 152, 185, 0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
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
    lineHeight: 19,
  },
  itemImage: {
    width: '100%',
    height: 150,
    borderRadius: 10,
    marginTop: 10,
  },
  itemDate: {
    color: '#8E8E93',
    fontSize: 11,
    marginTop: 8,
  },
});