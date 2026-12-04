import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
    collection,
    doc,
    getDocs,
    onSnapshot,
    query,
    updateDoc,
} from 'firebase/firestore';
import { Platform } from 'react-native';
import { db } from '../config/firebase';
import { normalizarTexto } from '../utils/agendaLirium';

const CHAVE_NOTIFICACOES_EXIBIDAS = '@lirium_notifs_exibidas_v1';
const CANAL_ID = 'lirium_avisos_alta_prioridade';

function obterNotificationsNativo() {
  if (Platform.OS === 'web') return null;
  if (Constants.appOwnership === 'expo') return null;
  try {
    return require('expo-notifications');
  } catch {
    return null;
  }
}

const Notifications = obterNotificationsNativo();

if (Notifications?.setNotificationHandler) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function garantirCanalNotificacao() {
  if (!Notifications || Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CANAL_ID, {
      name: 'Avisos Lirium Esmalteria',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF98B9',
      sound: 'default',
    });
  } catch {}
}

export async function registrarPushTokenUsuario(usuarioAuth) {
  if (!usuarioAuth?.uid || !Notifications) return null;

  try {
    await garantirCanalNotificacao();

    const { status: statusAtual } = await Notifications.getPermissionsAsync();
    let statusFinal = statusAtual;
    if (statusAtual !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      statusFinal = status;
    }

    if (statusFinal !== 'granted') {
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ||
      Constants?.easConfig?.projectId;

    const tokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    const expoPushToken = tokenResponse?.data;
    if (!expoPushToken) return null;

    const snapUsuarios = await getDocs(collection(db, 'usuarios'));
    const emailAuth = normalizarTexto(usuarioAuth.email);

    const docUsuario = snapUsuarios.docs.find((d) => {
      const u = d.data();
      return (
        d.id === usuarioAuth.uid ||
        u.uid === usuarioAuth.uid ||
        u.userId === usuarioAuth.uid ||
        (emailAuth && normalizarTexto(u.email) === emailAuth)
      );
    });

    if (docUsuario) {
      await updateDoc(doc(db, 'usuarios', docUsuario.id), {
        expoPushToken,
        uid: usuarioAuth.uid,
      });
    }

    return expoPushToken;
  } catch {
    return null;
  }
}

export function notificacaoPertenceAoUsuario(item, contextoUsuario) {
  if (!item || !contextoUsuario) return false;

  const publico = normalizarTexto(item.publicoAlvo || item.destinatarioGrupo);
  const nivel = normalizarTexto(contextoUsuario.nivelAcesso);

  const isProfissional =
    nivel === 'profissional' || nivel === 'funcionario';
  const isCliente = nivel === 'cliente' || !nivel;

  if (publico === 'funcionarios' || publico === 'profissionais' || publico === 'equipe') {
    if (!isProfissional) return false;
  } else if (publico === 'clientes') {
    if (!isCliente) return false;
  }

  const destId = String(item.destinatarioId || 'todos').trim();
  const destUid = String(item.destinatarioUid || '').trim();
  const destEmail = normalizarTexto(item.destinatarioEmail);

  if (!destId || normalizarTexto(destId) === 'todos') {
    return true;
  }

  const idsUsuario = new Set(
    [
      contextoUsuario.uid,
      contextoUsuario.docId,
      ...(Array.isArray(contextoUsuario.ids) ? contextoUsuario.ids : []),
    ]
      .filter(Boolean)
      .map((v) => String(v).trim())
  );

  if (idsUsuario.has(destId) || (destUid && idsUsuario.has(destUid))) {
    return true;
  }

  const emailUsuario = normalizarTexto(contextoUsuario.email);
  if (emailUsuario && destEmail && emailUsuario === destEmail) {
    return true;
  }

  return false;
}

export async function exibirNotificacaoLocal(item) {
  if (!Notifications) return;
  try {
    await garantirCanalNotificacao();

    await Notifications.scheduleNotificationAsync({
      content: {
        title: item.titulo || 'Lirium Esmalteria',
        body: item.mensagem || 'Você recebeu um novo aviso.',
        sound: 'default',
        data: { notificacaoId: item.id || '' },
      },
      trigger: null,
    });
  } catch {}
}

export function iniciarMonitoramentoNotificacoes(contextoUsuario) {
  if (!contextoUsuario?.uid) return () => {};

  return onSnapshot(
    query(collection(db, 'notificacoes')),
    async (snapshot) => {
      try {
        const rawCache = await AsyncStorage.getItem(CHAVE_NOTIFICACOES_EXIBIDAS);
        const exibidas = new Set(rawCache ? JSON.parse(rawCache) : []);
        let alterou = false;

        for (const docSnap of snapshot.docs) {
          const item = { id: docSnap.id, ...docSnap.data() };
          if (exibidas.has(item.id)) continue;

          if (notificacaoPertenceAoUsuario(item, contextoUsuario)) {
            await exibirNotificacaoLocal(item);
          }

          exibidas.add(item.id);
          alterou = true;
        }

        if (alterou) {
          const ultimas = Array.from(exibidas).slice(-100);
          await AsyncStorage.setItem(
            CHAVE_NOTIFICACOES_EXIBIDAS,
            JSON.stringify(ultimas)
          );
        }
      } catch {}
    },
    () => {}
  );
}

export async function enviarPushRemotoParaDestinatarios({
  tokens,
  titulo,
  mensagem,
  dadosExtras = {},
}) {
  const listaValida = Array.from(
    new Set(
      (tokens || []).filter(
        (t) =>
          typeof t === 'string' &&
          (t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['))
      )
    )
  );

  if (listaValida.length === 0) return;

  const mensagens = listaValida.map((to) => ({
    to,
    sound: 'default',
    title: titulo,
    body: mensagem,
    priority: 'high',
    channelId: CANAL_ID,
    data: dadosExtras,
  }));

  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(mensagens),
    });
  } catch {}
}