import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Drawer } from 'expo-router/drawer';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import BotaoAcessibilidade from '../../components/BotaoAcessibilidade';
import { obterOpcoesHeaderDrawer } from '../../components/HeaderMenuDrawer';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const MENU_PRINCIPAL_PROFISSIONAL = [
  { name: 'index', label: 'Minha Agenda', icon: 'calendar-outline' },
  { name: 'notificacoes', label: 'Notificações', icon: 'notifications-outline' },
  { name: 'ganhos', label: 'Minhas Comissões', icon: 'wallet-outline' },
  { name: 'disponibilidade', label: 'Disponibilidade', icon: 'time-outline' },
  { name: 'perfil', label: 'Meu Perfil', icon: 'person-circle-outline' },
];

const ROTAS_SECUNDARIAS_PROFISSIONAL = [
  { name: 'agenda', title: 'Agenda do Dia' },
  { name: 'agendar', title: 'Novo Agendamento' },
  { name: 'editar-perfil', title: 'Editar Perfil' },
];

function resolverFotoUri(dadosUsuario, usuarioAuth) {
  const campos = [
    dadosUsuario?.fotoPerfil,
    dadosUsuario?.fotoUrl,
    dadosUsuario?.fotoURL,
    dadosUsuario?.foto,
    dadosUsuario?.photoURL,
    dadosUsuario?.avatar,
    dadosUsuario?.imagem,
    dadosUsuario?.imagemUrl,
    usuarioAuth?.photoURL,
  ];

  for (const item of campos) {
    if (typeof item === 'string' && item.trim().length > 0) {
      const limpo = item.trim();
      if (
        limpo.startsWith('http://') ||
        limpo.startsWith('https://') ||
        limpo.startsWith('file://') ||
        limpo.startsWith('content://') ||
        limpo.startsWith('data:image/')
      ) {
        return limpo;
      }
      return `data:image/jpeg;base64,${limpo}`;
    }
  }

  return '';
}

function CustomProfissionalDrawerContent(props) {
  const router = useRouter();
  const { tema, config } = useAcessibilidade();
  const { state, navigation } = props;
  const rotaAtual = state?.routes?.[state.index]?.name;

  const [usuarioAuth, setUsuarioAuth] = useState(() => auth.currentUser);
  const [dadosUsuario, setDadosUsuario] = useState(null);
  const [erroFotoMenu, setErroFotoMenu] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
      setErroFotoMenu(false);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!usuarioAuth?.uid) {
      setDadosUsuario(null);
      return;
    }

    const unsubDoc = onSnapshot(
      doc(db, 'usuarios', usuarioAuth.uid),
      (snap) => {
        setDadosUsuario(snap.exists() ? snap.data() : null);
        setErroFotoMenu(false);
      },
      (error) => {
        console.error('Erro ao observar dados da profissional no menu:', error);
      }
    );

    return () => unsubDoc();
  }, [usuarioAuth?.uid]);

  const fotoMenuUri = resolverFotoUri(dadosUsuario, usuarioAuth);

  function handleLogout() {
    Alert.alert('Sair da Conta', 'Tem certeza de que deseja encerrar a sessão?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          try {
            if (navigation && typeof navigation.closeDrawer === 'function') {
              navigation.closeDrawer();
            }
            await signOut(auth);
          } catch (error) {
            console.error('Erro ao encerrar sessão:', error);
          } finally {
            router.replace('/');
          }
        },
      },
    ]);
  }

  return (
    <View style={[styles.drawerContainer, { backgroundColor: tema.bgPrimary }]}>
      <View
        style={[
          styles.drawerHeader,
          {
            backgroundColor: tema.bgSurface,
            borderBottomColor: tema.borderSubtle,
          },
        ]}
      >
        <Text style={[styles.brandTitle, { color: tema.accent, fontSize: tema.fontSize(16) }]}>
          Lirium Esmalteria
        </Text>
        {!config.modoCalmo && (
          <Text
            style={[
              styles.brandSub,
              { color: tema.textSecondary, fontSize: tema.fontSize(12) },
            ]}
          >
            Painel Profissional
          </Text>
        )}
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { gap: 6 + tema.espacoExtra }]}
        showsVerticalScrollIndicator={false}
      >
        {MENU_PRINCIPAL_PROFISSIONAL.map((item) => {
          const ativa = rotaAtual === item.name;
          const ehPerfil = item.name === 'perfil';
          const exibirAvatar = ehPerfil && Boolean(fotoMenuUri) && !erroFotoMenu;

          return (
            <TouchableOpacity
              key={item.name}
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: ativa }}
              style={[
                styles.itemBtn,
                {
                  minHeight: tema.minTouchHeight,
                  backgroundColor: ativa ? tema.accent : 'transparent',
                  borderColor: ativa
                    ? tema.accent
                    : config.altoContraste
                      ? tema.accentBorder
                      : 'transparent',
                },
              ]}
              onPress={() => {
                navigation.navigate(item.name);
                if (typeof navigation.closeDrawer === 'function') {
                  navigation.closeDrawer();
                }
              }}
            >
              {exibirAvatar ? (
                <Image
                  key={`${fotoMenuUri.slice(0, 32)}-${fotoMenuUri.length}`}
                  source={{ uri: fotoMenuUri }}
                  onError={() => setErroFotoMenu(true)}
                  style={[
                    styles.avatarMenu,
                    {
                      borderColor: ativa ? tema.textOnAccent : tema.accent,
                    },
                  ]}
                  resizeMode="cover"
                  accessibilityLabel="Foto de perfil"
                />
              ) : (
                <Ionicons
                  name={item.icon}
                  size={20}
                  color={ativa ? tema.textOnAccent : tema.textSecondary}
                  accessible={false}
                />
              )}
              <Text
                numberOfLines={1}
                style={[
                  styles.itemTexto,
                  {
                    color: ativa ? tema.textOnAccent : tema.textPrimary,
                    fontSize: tema.fontSize(14),
                    fontWeight: ativa ? 'bold' : '600',
                  },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TouchableOpacity
        hitSlop={tema.hitSlopPadrao}
        accessibilityRole="button"
        accessibilityLabel="Sair da conta"
        style={[
          styles.logoutBtn,
          {
            borderTopColor: tema.borderSubtle,
            minHeight: tema.minTouchHeight + 12,
          },
        ]}
        onPress={handleLogout}
      >
        <Ionicons name="log-out-outline" size={20} color={tema.danger} accessible={false} />
        <Text style={[styles.logoutTexto, { color: tema.danger, fontSize: tema.fontSize(14) }]}>
          Sair da conta
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default function ProfissionalLayout() {
  const { tema } = useAcessibilidade();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Drawer
        drawerContent={(props) => <CustomProfissionalDrawerContent {...props} />}
        screenOptions={{
          ...obterOpcoesHeaderDrawer(tema),
          drawerStyle: {
            backgroundColor: tema.bgPrimary,
            width: 280,
          },
        }}
      >
        {MENU_PRINCIPAL_PROFISSIONAL.map((item) => (
          <Drawer.Screen
            key={item.name}
            name={item.name}
            options={{ title: item.label }}
          />
        ))}

        {ROTAS_SECUNDARIAS_PROFISSIONAL.map((rota) => (
          <Drawer.Screen
            key={rota.name}
            name={rota.name}
            options={{
              title: rota.title,
              drawerItemStyle: { display: 'none' },
              href: null,
            }}
          />
        ))}
      </Drawer>

      <BotaoAcessibilidade />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  drawerContainer: {
    flex: 1,
  },
  drawerHeader: {
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 18,
    borderBottomWidth: 1,
    alignItems: 'center',
  },
  brandTitle: {
    fontWeight: 'bold',
    textAlign: 'center',
  },
  brandSub: {
    marginTop: 2,
    textAlign: 'center',
  },
  scrollContent: {
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  itemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
  },
  avatarMenu: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  itemTexto: {
    flex: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderTopWidth: 1,
  },
  logoutTexto: {
    fontWeight: 'bold',
  },
});