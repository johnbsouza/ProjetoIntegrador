import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auth, db } from '../config/firebase';
import { useAcessibilidade } from '../context/AcessibilidadeContext';
import { exibirNotificacaoLocal } from '../services/pushLirium';
import { normalizarTexto } from '../utils/agendaLirium';

export default function ObservadorNotificacoesGrupo({ grupo }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tema } = useAcessibilidade();

  const accent = tema?.accent || '#FF98B9';
  const cardBg = tema?.bgSurface || '#2B2E2B';

  const [usuarioAuth, setUsuarioAuth] = useState(() => auth.currentUser || null);
  const [perfilUsuario, setPerfilUsuario] = useState(null);
  const [bannerAviso, setBannerAviso] = useState(null);

  const exibidasRef = useRef(new Set());
  const cargaInicialRef = useRef(true);
  const slideAnim = useRef(new Animated.Value(-180)).current;
  const timerRef = useRef(null);

  function esconderBanner() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    Animated.timing(slideAnim, {
      toValue: -180,
      duration: 220,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setBannerAviso(null);
      }
    });
  }

  function mostrarBannerNaTela(aviso) {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    setBannerAviso(aviso);
    slideAnim.setValue(-180);

    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
      damping: 16,
      stiffness: 180,
    }).start();

    timerRef.current = setTimeout(() => {
      esconderBanner();
    }, 5500);
  }

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user || null);
      cargaInicialRef.current = true;
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!usuarioAuth) {
      setPerfilUsuario(null);
      return;
    }

    const unsubUsuarios = onSnapshot(
      query(collection(db, 'usuarios')),
      (snap) => {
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
        setPerfilUsuario(encontrado || null);
      },
      () => {}
    );

    return () => unsubUsuarios();
  }, [usuarioAuth]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!usuarioAuth?.uid || !grupo) return;

    const grupoNorm = normalizarTexto(grupo);
    const isGrupoEquipe =
      grupoNorm === 'profissionais' ||
      grupoNorm === 'funcionarios' ||
      grupoNorm === 'equipe';

    const idsUsuario = new Set(
      [
        usuarioAuth.uid,
        perfilUsuario?.id,
        perfilUsuario?.uid,
        perfilUsuario?.userId,
      ]
        .filter(Boolean)
        .map((v) => String(v).trim())
    );
    const emailUsuario = normalizarTexto(usuarioAuth.email || perfilUsuario?.email);

    const unsubscribe = onSnapshot(
      query(collection(db, 'notificacoes')),
      async (snapshot) => {
        const itens = snapshot.docs
          .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
          .filter((item) => {
            const publico = normalizarTexto(item.publicoAlvo || item.destinatarioGrupo);
            const alvoEquipe =
              publico === 'funcionarios' ||
              publico === 'profissionais' ||
              publico === 'equipe';
            const alvoClientes = publico === 'clientes';

            if (isGrupoEquipe && !alvoEquipe) return false;
            if (!isGrupoEquipe && !alvoClientes) return false;

            const destId = String(item.destinatarioId || 'todos').trim();
            const destUid = String(item.destinatarioUid || '').trim();
            const destEmail = normalizarTexto(item.destinatarioEmail);

            if (!destId || normalizarTexto(destId) === 'todos') {
              return true;
            }

            if (idsUsuario.has(destId) || (destUid && idsUsuario.has(destUid))) {
              return true;
            }

            if (emailUsuario && destEmail && emailUsuario === destEmail) {
              return true;
            }

            return false;
          })
          .sort((a, b) => {
            const msA = a.criadoEm?.toMillis ? a.criadoEm.toMillis() : 0;
            const msB = b.criadoEm?.toMillis ? b.criadoEm.toMillis() : 0;
            return msB - msA;
          });

        if (cargaInicialRef.current) {
          itens.forEach((item) => exibidasRef.current.add(item.id));
          cargaInicialRef.current = false;
          return;
        }

        for (const aviso of itens) {
          const jaLida =
            Array.isArray(aviso.lidaPor) && aviso.lidaPor.includes(usuarioAuth.uid);
          if (!jaLida && !exibidasRef.current.has(aviso.id)) {
            exibidasRef.current.add(aviso.id);
            mostrarBannerNaTela(aviso);
            await exibirNotificacaoLocal(aviso);
            break;
          }
        }
      },
      () => {}
    );

    return () => unsubscribe();
  }, [usuarioAuth, perfilUsuario, grupo]);

  function abrirTelaNotificacoes() {
    esconderBanner();
    const rotaDestino =
      grupo === 'profissionais' || grupo === 'funcionarios'
        ? '/(profissional)/notificacoes'
        : '/(cliente)/notificacoes';
    router.push(rotaDestino);
  }

  if (!bannerAviso) {
    return null;
  }

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top, 12) + 8,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={abrirTelaNotificacoes}
        style={[
          styles.popupCard,
          {
            backgroundColor: cardBg,
            borderColor: accent,
          },
        ]}
      >
        <View style={[styles.iconBox, { backgroundColor: 'rgba(255, 152, 185, 0.16)' }]}>
          <Ionicons name="notifications" size={20} color={accent} />
        </View>

        <View style={styles.textBox}>
          <Text style={[styles.tagText, { color: accent }]}>NOVA NOTIFICAÇÃO</Text>
          <Text numberOfLines={1} style={styles.titleText}>
            {bannerAviso.titulo || 'Lirium Esmalteria'}
          </Text>
          <Text numberOfLines={2} style={styles.bodyText}>
            {bannerAviso.mensagem || ''}
          </Text>
        </View>

        <TouchableOpacity
          onPress={esconderBanner}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.closeBtn}
        >
          <Ionicons name="close" size={18} color="#B8B8B8" />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 9999,
    elevation: 20,
  },
  popupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1.5,
    gap: 12,
    ...Platform.select({
      android: {
        elevation: 12,
      },
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
      },
    }),
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textBox: {
    flex: 1,
  },
  tagText: {
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 2,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  bodyText: {
    color: '#D8D8D8',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
});