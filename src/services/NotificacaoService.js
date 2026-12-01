import Constants from 'expo-constants';
import {
    addDoc,
    collection,
    serverTimestamp,
} from 'firebase/firestore';
import { Platform } from 'react-native';
import { db } from '../config/firebase';

const CANAL_PROMOCOES_ID = 'lirium_promocoes_avisos';
const isExpoGo = Constants.appOwnership === 'expo';

let NotificationsModule = null;

function obterNotifications() {
  if (isExpoGo) return null;
  if (NotificationsModule) return NotificationsModule;
  try {
    const mod = require('expo-notifications');
    NotificationsModule = mod;
    if (typeof mod.setNotificationHandler === 'function') {
      mod.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }
    return mod;
  } catch {
    return null;
  }
}

async function garantirCanalAndroid(Notifications) {
  if (Platform.OS !== 'android' || !Notifications?.setNotificationChannelAsync) return;
  await Notifications.setNotificationChannelAsync(CANAL_PROMOCOES_ID, {
    name: 'Promoções e Avisos Lirium',
    importance: Notifications.AndroidImportance?.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
}

export async function dispararNotificacaoLocal({
  titulo,
  mensagem,
}) {
  const Notifications = obterNotifications();
  if (!Notifications) return;

  try {
    await garantirCanalAndroid(Notifications);
    if (typeof Notifications.getPermissionsAsync === 'function') {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted' && typeof Notifications.requestPermissionsAsync === 'function') {
        await Notifications.requestPermissionsAsync();
      }
    }

    if (typeof Notifications.scheduleNotificationAsync === 'function') {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: titulo || 'Nova novidade da Lirium',
          body: mensagem || '',
          sound: true,
        },
        trigger: Platform.OS === 'android' ? { channelId: CANAL_PROMOCOES_ID } : null,
      });
    }
  } catch (error) {
    console.error('Erro ao exibir notificação local:', error);
  }
}

export async function publicarNotificacaoAdmin({
  titulo,
  mensagem,
  tipo = 'promocao',
  autorId = '',
  autorNome = 'Administração',
}) {
  const tituloLimpo = String(titulo || '').trim();
  const mensagemLimpa = String(mensagem || '').trim();

  if (!tituloLimpo || !mensagemLimpa) {
    throw new Error('Título e mensagem são obrigatórios.');
  }

  return addDoc(collection(db, 'notificacoes'), {
    titulo: tituloLimpo,
    mensagem: mensagemLimpa,
    tipo,
    destino: 'clientes',
    autorId,
    autorNome,
    ativa: true,
    criadoEm: serverTimestamp(),
  });
}