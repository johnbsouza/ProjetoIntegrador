import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function PerfilAdminScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);

  const carregarPerfil = useCallback(async (userAtivo = auth.currentUser) => {
    setCarregando(true);
    try {
      if (!userAtivo) {
        setUsuario({
          nome: 'Administrador',
          email: '',
          fotoPerfil: null,
        });
        return;
      }

      const snap = await getDoc(doc(db, 'usuarios', userAtivo.uid));
      if (snap.exists()) {
        setUsuario(snap.data());
      } else {
        setUsuario({
          nome: userAtivo.displayName || 'Administrador',
          email: userAtivo.email || '',
          fotoPerfil: null,
        });
      }
    } catch (error) {
      console.error('Erro ao buscar perfil:', error);
      setUsuario({
        nome: userAtivo?.displayName || 'Administrador',
        email: userAtivo?.email || '',
        fotoPerfil: null,
      });
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      carregarPerfil(user);
    });
    return () => unsubscribe();
  }, [carregarPerfil]);

  useFocusEffect(
    useCallback(() => {
      carregarPerfil(auth.currentUser);
    }, [carregarPerfil])
  );

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  function handleLogout() {
    Alert.alert(
      'Sair da Conta',
      'Tem certeza de que deseja encerrar a sua sessão?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: async () => {
            try {
              await signOut(auth);
              router.replace('/');
            } catch (error) {
              console.error('Erro ao encerrar sessão:', error);
              Alert.alert('Erro', 'Não foi possível encerrar a sessão.');
            }
          },
        },
      ]
    );
  }

  const nomeExibicao = usuario?.nome || 'Administrador';
  const emailExibicao = usuario?.email || auth.currentUser?.email || '';
  const inicial = nomeExibicao.charAt(0).toUpperCase();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      <StatusBar barStyle="light-content" backgroundColor={tema.bgPrimary} translucent />

      <View style={styles.topBar}>
        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Abrir menu lateral"
          style={[
            styles.menuButton,
            {
              minWidth: tema.minTouchHeight,
              minHeight: tema.minTouchHeight,
            },
          ]}
          onPress={abrirMenuLateral}
        >
          <Ionicons name="menu" size={24} color={tema.accent} accessible={false} />
        </TouchableOpacity>
        <Text
          accessibilityRole="header"
          style={[
            styles.tituloTopo,
            { color: tema.textPrimary, fontSize: tema.fontSize(20) },
          ]}
        >
          Meu Perfil
        </Text>
      </View>

      {carregando ? (
        <ActivityIndicator
          color={tema.accent}
          accessibilityLabel="Carregando perfil"
          style={{ marginTop: 40 }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 88 + tema.espacoExtra },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View
            accessible
            accessibilityLabel={`Perfil de ${nomeExibicao}, e-mail ${emailExibicao}`}
            style={[
              styles.profileCard,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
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
              {usuario?.fotoPerfil ? (
                <Image
                  source={{ uri: usuario.fotoPerfil }}
                  accessibilityLabel={`Foto de perfil de ${nomeExibicao}`}
                  style={styles.avatarImage}
                />
              ) : (
                <Text
                  style={[
                    styles.avatarText,
                    { color: tema.textOnAccent, fontSize: tema.fontSize(30) },
                  ]}
                >
                  {inicial}
                </Text>
              )}
            </View>
            <Text
              style={[
                styles.userName,
                { color: tema.textPrimary, fontSize: tema.fontSize(20) },
              ]}
            >
              {nomeExibicao}
            </Text>
            <Text
              style={[
                styles.userEmail,
                { color: tema.textSecondary, fontSize: tema.fontSize(13) },
              ]}
            >
              {emailExibicao}
            </Text>
          </View>

          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Editar Perfil"
            style={[
              styles.menuItem,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                minHeight: tema.minTouchHeight,
                paddingVertical: 16 + tema.espacoExtra / 2,
              },
            ]}
            onPress={() => router.push('/(admin)/editar-perfil')}
          >
            <View style={styles.menuIconInfo}>
              <Ionicons name="create-outline" size={22} color={tema.accent} accessible={false} />
              <Text
                style={[
                  styles.menuText,
                  { color: tema.textPrimary, fontSize: tema.fontSize(16) },
                ]}
              >
                Editar Perfil
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={tema.textSecondary} accessible={false} />
          </TouchableOpacity>

          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Sair da Conta"
            style={[
              styles.logoutButton,
              {
                minHeight: tema.minTouchHeight,
                backgroundColor: tema.dangerSoft,
                borderColor: tema.danger,
                marginTop: 20 + tema.espacoExtra,
              },
            ]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={22} color={tema.danger} accessible={false} />
            <Text
              style={[
                styles.logoutText,
                { color: tema.danger, fontSize: tema.fontSize(16) },
              ]}
            >
              Sair da Conta
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20 },
  topBar: { flexDirection: 'row', alignItems: 'center', marginVertical: 15 },
  menuButton: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  tituloTopo: { fontWeight: 'bold', marginLeft: 12, letterSpacing: 0.4 },
  content: { paddingTop: 6 },
  profileCard: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  avatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 2,
  },
  avatarImage: { width: 80, height: 80, borderRadius: 40 },
  avatarText: { fontWeight: 'bold' },
  userName: { fontWeight: 'bold', marginBottom: 4 },
  userEmail: {},
  menuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
  },
  menuIconInfo: { flexDirection: 'row', alignItems: 'center' },
  menuText: { marginLeft: 14, fontWeight: '600' },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1,
  },
  logoutText: { fontWeight: 'bold', marginLeft: 10 },
});