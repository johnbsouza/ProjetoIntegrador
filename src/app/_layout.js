import { Stack, useRouter, useSegments } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ActivityIndicator, LogBox, View } from 'react-native';
import { auth, db } from '../config/firebase';
import { AcessibilidadeProvider } from '../context/AcessibilidadeContext';
import {
  iniciarMonitoramentoNotificacoes,
  registrarPushTokenUsuario,
} from '../services/pushLirium';
import { normalizarTexto } from '../utils/agendaLirium';
import LoginTela from './index';

LogBox.ignoreLogs([
  'Missing or insufficient permissions',
  'FirebaseError: Missing or insufficient permissions',
  "The action 'POP_TO_TOP' was not handled by any navigator",
]);

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const [user, setUser] = useState(undefined);
  const [nivelAcesso, setNivelAcesso] = useState(null);

  useEffect(() => {
    let unsubUsuarios = null;
    let unsubNotificacoes = null;

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      if (unsubUsuarios) {
        unsubUsuarios();
        unsubUsuarios = null;
      }
      if (unsubNotificacoes) {
        unsubNotificacoes();
        unsubNotificacoes = null;
      }

      if (!currentUser) {
        setUser(null);
        setNivelAcesso(null);
        return;
      }

      setUser(currentUser);
      registrarPushTokenUsuario(currentUser);

      unsubUsuarios = onSnapshot(
        query(collection(db, 'usuarios')),
        (snap) => {
          if (!auth.currentUser) return;
          const emailAuth = normalizarTexto(currentUser.email);
          const perfil = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .find(
              (u) =>
                u.id === currentUser.uid ||
                u.uid === currentUser.uid ||
                u.userId === currentUser.uid ||
                (emailAuth && normalizarTexto(u.email) === emailAuth)
            );

          const nivel = normalizarTexto(
            perfil?.nivelAcesso || perfil?.cargo || perfil?.role || 'cliente'
          );
          setNivelAcesso(nivel);

          if (unsubNotificacoes) {
            unsubNotificacoes();
          }

          unsubNotificacoes = iniciarMonitoramentoNotificacoes({
            uid: currentUser.uid,
            docId: perfil?.id || currentUser.uid,
            ids: [currentUser.uid, perfil?.id, perfil?.uid, perfil?.userId].filter(Boolean),
            email: currentUser.email || perfil?.email || null,
            nivelAcesso: nivel,
          });
        },
        () => {
          if (auth.currentUser) {
            setNivelAcesso('cliente');
          }
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubUsuarios) unsubUsuarios();
      if (unsubNotificacoes) unsubNotificacoes();
    };
  }, []);

  useEffect(() => {
    if (!user || !nivelAcesso) return;

    const grupoAtual = segments?.[0];
    if (!grupoAtual || grupoAtual === 'index') {
      if (nivelAcesso === 'admin' || nivelAcesso === 'administrador') {
        router.replace('/(admin)');
      } else if (nivelAcesso === 'profissional' || nivelAcesso === 'funcionario') {
        router.replace('/(profissional)');
      } else {
        router.replace('/(cliente)');
      }
    }
  }, [user, nivelAcesso, segments, router]);

  if (user === undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: '#1E201E', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#FF98B9" />
      </View>
    );
  }

  const rotaPublica =
    segments?.[0] === 'cadastro' || segments?.[0] === 'esqueci-senha';

  if (!user && !rotaPublica) {
    return (
      <AcessibilidadeProvider>
        <LoginTela />
      </AcessibilidadeProvider>
    );
  }

  return (
    <AcessibilidadeProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AcessibilidadeProvider>
  );
}