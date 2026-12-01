import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import { dispararNotificacaoLocal } from '../../services/NotificacaoService';

function formatarDataNotificacao(valor) {
  if (!valor) return '';
  const data = typeof valor?.toDate === 'function' ? valor.toDate() : new Date(valor);
  if (Number.isNaN(data.getTime())) return '';
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const hora = String(data.getHours()).padStart(2, '0');
  const min = String(data.getMinutes()).padStart(2, '0');
  return `${dia}/${mes} às ${hora}:${min}`;
}

export default function NotificacoesClienteScreen() {
  const { tema, config } = useAcessibilidade();
  const uid = auth.currentUser?.uid || 'anonimo';
  const chaveLidas = `@lirium_notif_lidas_${uid}`;

  const [notificacoes, setNotificacoes] = useState([]);
  const [lidasIds, setLidasIds] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const inicializadoRef = useRef(false);
  const idsConhecidosRef = useRef(new Set());

  useEffect(() => {
    let ativo = true;
    async function carregarLidas() {
      try {
        const salvo = await AsyncStorage.getItem(chaveLidas);
        if (ativo && salvo) {
          setLidasIds(JSON.parse(salvo));
        }
      } catch (error) {
        console.error('Erro ao carregar notificações lidas:', error);
      }
    }
    carregarLidas();
    return () => {
      ativo = false;
    };
  }, [chaveLidas]);

  useEffect(() => {
    const qNotif = query(
      collection(db, 'notificacoes'),
      where('destino', '==', 'clientes')
    );

    const unsubscribe = onSnapshot(
      qNotif,
      (snap) => {
        const lista = [];
        snap.forEach((docSnap) => {
          const dados = docSnap.data();
          if (dados.ativa === false) return;
          const ms =
            typeof dados.criadoEm?.toMillis === 'function'
              ? dados.criadoEm.toMillis()
              : Number(dados.criadoEm) || 0;
          lista.push({
            id: docSnap.id,
            ...dados,
            _ordemMs: ms,
          });
        });

        lista.sort((a, b) => b._ordemMs - a._ordemMs);

        if (!inicializadoRef.current) {
          lista.forEach((item) => idsConhecidosRef.current.add(item.id));
          inicializadoRef.current = true;
        } else {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const novoId = change.doc.id;
              if (!idsConhecidosRef.current.has(novoId)) {
                idsConhecidosRef.current.add(novoId);
                const dadosNovos = change.doc.data();
                if (dadosNovos?.ativa !== false) {
                  dispararNotificacaoLocal({
                    titulo: dadosNovos.titulo || 'Nova promoção na Lirium',
                    mensagem: dadosNovos.mensagem || 'Confira os detalhes no aplicativo.',
                  });
                }
              }
            }
          });
        }

        setNotificacoes(lista);
        setCarregando(false);
      },
      (error) => {
        console.error('Erro ao escutar notificações:', error);
        setCarregando(false);
      }
    );

    return () => unsubscribe();
  }, []);

  async function marcarComoLida(id) {
    if (lidasIds.includes(id)) return;
    const atualizada = [...lidasIds, id];
    setLidasIds(atualizada);
    try {
      await AsyncStorage.setItem(chaveLidas, JSON.stringify(atualizada));
    } catch (error) {
      console.error('Erro ao salvar notificação lida:', error);
    }
  }

  const naoLidasCount = useMemo(
    () => notificacoes.filter((item) => !lidasIds.includes(item.id)).length,
    [notificacoes, lidasIds]
  );

  function renderItem({ item }) {
    const lida = lidasIds.includes(item.id);
    const ehPromocao = item.tipo === 'promocao';
    const dataFmt = formatarDataNotificacao(item.criadoEm);

    return (
      <TouchableOpacity
        hitSlop={tema.hitSlopPadrao}
        accessibilityRole="button"
        accessibilityLabel={`${ehPromocao ? 'Promoção' : 'Aviso'}: ${item.titulo}. ${item.mensagem}. ${lida ? 'Lida' : 'Não lida'}`}
        onPress={() => marcarComoLida(item.id)}
        style={[
          styles.card,
          {
            backgroundColor: lida ? tema.bgElevated : tema.bgSurface,
            borderColor: !lida
              ? tema.accentBorder
              : config.altoContraste
                ? tema.accentBorder
                : tema.borderSubtle,
            opacity: lida && !config.altoContraste ? 0.88 : 1,
          },
        ]}
      >
        <View style={styles.cardTopo}>
          <View style={styles.tagRow}>
            <Ionicons
              name={ehPromocao ? 'pricetag-outline' : 'megaphone-outline'}
              size={18}
              color={tema.accent}
              accessible={false}
            />
            <Text
              style={[
                styles.tagTexto,
                { color: tema.accent, fontSize: tema.fontSize(12) },
              ]}
            >
              {ehPromocao ? 'Promoção' : 'Informação'}
            </Text>
          </View>

          {!lida && (
            <View style={[styles.badgeNova, { backgroundColor: tema.accent }]}>
              <Text
                style={[
                  styles.badgeNovaTexto,
                  { color: tema.textOnAccent, fontSize: tema.fontSize(10) },
                ]}
              >
                Nova
              </Text>
            </View>
          )}
        </View>

        <Text
          style={[
            styles.titulo,
            { color: tema.textPrimary, fontSize: tema.fontSize(16) },
          ]}
        >
          {item.titulo}
        </Text>

        <Text
          style={[
            styles.mensagem,
            { color: tema.textSecondary, fontSize: tema.fontSize(13) },
          ]}
        >
          {item.mensagem}
        </Text>

        <View style={[styles.rodape, { borderTopColor: tema.borderSubtle }]}>
          <Text
            style={[
              styles.metaTexto,
              { color: tema.textSecondary, fontSize: tema.fontSize(11) },
            ]}
          >
            {item.autorNome || 'Lirium Esmalteria & Spa'}
            {dataFmt ? ` • ${dataFmt}` : ''}
          </Text>
          <Text
            style={[
              styles.acaoTexto,
              { color: tema.accent, fontSize: tema.fontSize(12) },
            ]}
          >
            {lida ? 'Lida' : 'Marcar como lida'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      {!config.modoCalmo && (
        <View style={styles.subHeader}>
          <Text
            style={[
              styles.subHeaderTexto,
              { color: tema.textSecondary, fontSize: tema.fontSize(12) },
            ]}
          >
            {naoLidasCount > 0
              ? `${naoLidasCount} ${naoLidasCount === 1 ? 'novidade não lida' : 'novidades não lidas'}`
              : 'Promoções e avisos do salão'}
          </Text>
        </View>
      )}

      {carregando ? (
        <ActivityIndicator
          size="large"
          color={tema.accent}
          accessibilityLabel="Carregando notificações"
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={notificacoes}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            paddingTop: config.modoCalmo ? 16 : 6,
            paddingBottom: 96 + tema.espacoExtra,
            gap: 12 + tema.espacoExtra,
            flexGrow: 1,
          }}
          ListEmptyComponent={
            <View style={styles.vazioBox}>
              <Ionicons
                name="notifications-off-outline"
                size={46}
                color={tema.textMuted}
                accessible={false}
              />
              <Text
                style={[
                  styles.vazioTitulo,
                  { color: tema.textPrimary, fontSize: tema.fontSize(16) },
                ]}
              >
                Nenhuma notificação por enquanto
              </Text>
              <Text
                style={[
                  styles.vazioSub,
                  { color: tema.textSecondary, fontSize: tema.fontSize(13) },
                ]}
              >
                Quando o salão disparar promoções ou avisos, eles aparecerão aqui.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  subHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  subHeaderTexto: {
    fontWeight: '600',
  },
  card: {
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    gap: 8,
  },
  cardTopo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tagTexto: { fontWeight: 'bold' },
  badgeNova: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  badgeNovaTexto: { fontWeight: 'bold' },
  titulo: { fontWeight: 'bold' },
  mensagem: { lineHeight: 19 },
  rodape: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
  },
  metaTexto: {},
  acaoTexto: { fontWeight: 'bold' },
  vazioBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 60,
    gap: 8,
  },
  vazioTitulo: { fontWeight: 'bold', textAlign: 'center' },
  vazioSub: { textAlign: 'center', lineHeight: 19 },
});