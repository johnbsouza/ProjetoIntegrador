import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { Drawer } from 'expo-router/drawer';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import BotaoAcessibilidade from '../../components/BotaoAcessibilidade';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const ITENS_MENU = [
  { rota: '/(admin)', matcher: '/(admin)', titulo: 'Dashboard', icone: 'grid-outline' },
  { rota: '/(admin)/notificacoes', matcher: '/notificacoes', titulo: 'Notificações', icone: 'notifications-outline' },
  { rota: '/(admin)/agenda', matcher: '/agenda', titulo: 'Agenda', icone: 'calendar-outline' },
  { rota: '/(admin)/clientes', matcher: '/clientes', titulo: 'Contatos de Clientes', icone: 'people-outline' },
  { rota: '/(admin)/catalogo-equipe', matcher: '/catalogo-equipe', titulo: 'Catálogo e Equipe', icone: 'layers-outline' },
  { rota: '/(admin)/pacotes', matcher: '/pacotes', titulo: 'Pacotes de Serviços', icone: 'gift-outline' },
  { rota: '/(admin)/caixa', matcher: '/caixa', titulo: 'Caixa', icone: 'cash-outline' },
  { rota: '/(admin)/despesas', matcher: '/despesas', titulo: 'Despesas', icone: 'receipt-outline' },
  { rota: '/(admin)/relatorios', matcher: '/relatorios', titulo: 'Relatórios', icone: 'bar-chart-outline' },
  { rota: '/(admin)/gerenciar-usuarios', matcher: '/gerenciar-usuarios', titulo: 'Controle de Acessos', icone: 'shield-checkmark-outline' },
  { rota: '/(admin)/perfil', matcher: '/perfil', titulo: 'Meu Perfil', icone: 'person-circle-outline' },
  { rota: '/(admin)/ajuda', matcher: '/ajuda', titulo: 'Ajuda', icone: 'help-circle-outline' },
  { rota: '/(admin)/guia', matcher: '/guia', titulo: 'Guia', icone: 'book-outline' },
];

function ConteudoDrawerCustomizado(props) {
  const router = useRouter();
  const pathname = usePathname();
  const { tema, config } = useAcessibilidade();
  const { onIniciarLogout } = props;
  const [perfil, setPerfil] = useState({
    nome: 'Lirium Esmalteria',
    fotoPerfil: null,
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setPerfil({ nome: 'Lirium Esmalteria', fotoPerfil: null });
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'usuarios', user.uid));
        if (snap.exists()) {
          const dados = snap.data();
          setPerfil({
            nome: dados.nome || user.displayName || 'Administrador',
            fotoPerfil: dados.fotoPerfil || null,
          });
        } else {
          setPerfil({
            nome: user.displayName || 'Administrador',
            fotoPerfil: null,
          });
        }
      } catch (error) {
        if (auth.currentUser) {
          console.error('Erro ao carregar foto do perfil no drawer:', error);
        }
        setPerfil({
          nome: user.displayName || 'Administrador',
          fotoPerfil: null,
        });
      }
    });

    return () => unsubscribe();
  }, []);

  const inicial = (perfil.nome || 'A').charAt(0).toUpperCase();

  function navegarPara(rota) {
    props.navigation?.closeDrawer?.();
    router.push(rota);
  }

  function handleLogout() {
    if (Platform.OS === 'web') {
      if (window.confirm('Tem certeza de que deseja encerrar a sessão?')) {
        onIniciarLogout?.(props.navigation);
      }
      return;
    }

    Alert.alert('Sair da Conta', 'Tem certeza de que deseja encerrar a sessão?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: () => onIniciarLogout?.(props.navigation),
      },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: tema.bgSurface }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 28, paddingBottom: 24, paddingHorizontal: 12 }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.drawerHeader,
            { borderBottomColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle },
          ]}
        >
          <View
            style={[
              styles.avatarContainer,
              {
                backgroundColor: tema.accent,
                borderColor: tema.accentBorder,
              },
            ]}
          >
            {perfil.fotoPerfil ? (
              <Image
                source={{ uri: perfil.fotoPerfil }}
                accessibilityLabel={`Foto de perfil de ${perfil.nome}`}
                style={styles.avatarImagem}
              />
            ) : (
              <Text
                style={[
                  styles.avatarInicial,
                  { color: tema.textOnAccent, fontSize: tema.fontSize(17) },
                ]}
              >
                {inicial}
              </Text>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={[
                styles.drawerTitulo,
                { color: tema.accent, fontSize: tema.fontSize(16) },
              ]}
            >
              {perfil.nome}
            </Text>
            <Text
              style={[
                styles.drawerSub,
                { color: tema.textSecondary, fontSize: tema.fontSize(12) },
              ]}
            >
              Painel Administrativo
            </Text>
          </View>
        </View>

        <View style={{ gap: 4 }}>
          {ITENS_MENU.map((item) => {
            const ativo =
              item.matcher === '/(admin)'
                ? pathname === '/(admin)' || pathname === '/'
                : pathname?.endsWith(item.matcher);

            return (
              <TouchableOpacity
                key={item.rota}
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
                style={[
                  styles.itemBtn,
                  {
                    backgroundColor: ativo ? tema.bgElevated : 'transparent',
                    minHeight: Math.max(46, tema.minTouchHeight),
                  },
                ]}
                onPress={() => navegarPara(item.rota)}
              >
                <Ionicons
                  name={item.icone}
                  size={20}
                  color={ativo ? tema.accent : tema.textSecondary}
                  accessible={false}
                />
                <Text
                  style={[
                    styles.itemTexto,
                    {
                      color: ativo ? tema.accent : tema.textSecondary,
                      fontSize: tema.fontSize(14),
                    },
                  ]}
                >
                  {item.titulo}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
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

export default function AdminLayout() {
  const { tema } = useAcessibilidade();
  const [saindo, setSaindo] = useState(false);

  async function executarLogout(navigation) {
    try {
      navigation?.closeDrawer?.();
      setSaindo(true);
      await new Promise((resolve) => setTimeout(resolve, 150));
      await signOut(auth);
    } catch (error) {
      setSaindo(false);
      console.error('Erro ao encerrar sessão:', error);
    }
  }

  if (saindo || !auth.currentUser) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: tema?.bgPrimary || '#1E201E',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color={tema?.accent || '#FF98B9'} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: tema.bgPrimary }}>
      <StatusBar barStyle="light-content" backgroundColor={tema.bgPrimary} translucent />
      <Drawer
        drawerContent={(props) => (
          <ConteudoDrawerCustomizado {...props} onIniciarLogout={executarLogout} />
        )}
        screenOptions={{
          headerShown: false,
          drawerStyle: {
            backgroundColor: tema.bgSurface,
            width: 280,
          },
        }}
      >
        <Drawer.Screen name="index" options={{ title: 'Dashboard' }} />
        <Drawer.Screen name="notificacoes" options={{ title: 'Notificações' }} />
        <Drawer.Screen name="agenda" options={{ title: 'Agenda' }} />
        <Drawer.Screen name="clientes" options={{ title: 'Contatos de Clientes' }} />
        <Drawer.Screen name="catalogo-equipe" options={{ title: 'Catálogo e Equipe' }} />
        <Drawer.Screen name="pacotes" options={{ title: 'Pacotes de Serviços' }} />
        <Drawer.Screen name="caixa" options={{ title: 'Caixa' }} />
        <Drawer.Screen name="despesas" options={{ title: 'Despesas' }} />
        <Drawer.Screen name="relatorios" options={{ title: 'Relatórios' }} />
        <Drawer.Screen name="gerenciar-usuarios" options={{ title: 'Controle de Acessos' }} />
        <Drawer.Screen name="perfil" options={{ title: 'Meu Perfil' }} />
        <Drawer.Screen name="ajuda" options={{ title: 'Ajuda' }} />
        <Drawer.Screen name="guia" options={{ title: 'Guia' }} />
        <Drawer.Screen name="servicos" options={{ drawerItemStyle: { display: 'none' } }} />
        <Drawer.Screen name="equipe" options={{ drawerItemStyle: { display: 'none' } }} />
        <Drawer.Screen name="lista-profissionais" options={{ drawerItemStyle: { display: 'none' } }} />
        <Drawer.Screen name="editar-perfil" options={{ drawerItemStyle: { display: 'none' } }} />
        <Drawer.Screen name="editar-profissional" options={{ drawerItemStyle: { display: 'none' } }} />
        <Drawer.Screen name="novo-profissional" options={{ drawerItemStyle: { display: 'none' } }} />
      </Drawer>
      <BotaoAcessibilidade />
    </View>
  );
}

const styles = StyleSheet.create({
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
    paddingBottom: 18,
    marginBottom: 10,
    borderBottomWidth: 1,
  },
  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImagem: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarInicial: {
    fontWeight: 'bold',
  },
  drawerTitulo: {
    fontWeight: 'bold',
  },
  drawerSub: {
    marginTop: 2,
  },
  itemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  itemTexto: {
    fontWeight: '600',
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