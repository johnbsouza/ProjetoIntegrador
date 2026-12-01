import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { onAuthStateChanged, reload, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

function extrairFotoUri(dadosUsuario, usuarioAtual) {
  const candidatos = [
    dadosUsuario?.fotoPerfil,
    dadosUsuario?.fotoUrl,
    dadosUsuario?.fotoURL,
    dadosUsuario?.foto,
    dadosUsuario?.photoURL,
    dadosUsuario?.avatar,
    dadosUsuario?.imagem,
    dadosUsuario?.imagemUrl,
    usuarioAtual?.photoURL,
  ];

  for (const valor of candidatos) {
    if (typeof valor === 'string' && valor.trim().length > 0) {
      const limpo = valor.trim();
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

export default function PerfilProfissionalScreen() {
  const router = useRouter();
  const { tema, config } = useAcessibilidade();

  const [usuarioAtual, setUsuarioAtual] = useState(() => auth.currentUser);
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erroImagem, setErroImagem] = useState(false);
  const [versaoAuth, setVersaoAuth] = useState(0);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAtual(user);
      setErroImagem(false);
      if (!user) {
        setCarregando(false);
      }
    });
    return () => unsubAuth();
  }, []);

  useFocusEffect(
    useCallback(() => {
      setErroImagem(false);
      if (auth.currentUser) {
        reload(auth.currentUser)
          .then(() => {
            setUsuarioAtual(auth.currentUser);
            setVersaoAuth((v) => v + 1);
          })
          .catch(() => {});
      }
    }, [])
  );

  useEffect(() => {
    if (!usuarioAtual?.uid) {
      setCarregando(false);
      return;
    }

    setCarregando(true);
    const unsub = onSnapshot(
      doc(db, 'usuarios', usuarioAtual.uid),
      (snap) => {
        if (snap.exists()) {
          setUsuario(snap.data());
        } else {
          setUsuario({
            nome: usuarioAtual.displayName || 'Profissional',
            email: usuarioAtual.email || '',
          });
        }
        setErroImagem(false);
        setCarregando(false);
      },
      (error) => {
        console.error('Erro ao buscar dados do perfil:', error);
        setCarregando(false);
      }
    );

    return () => unsub();
  }, [usuarioAtual?.uid, usuarioAtual?.displayName, usuarioAtual?.email]);

  function handleLogout() {
    Alert.alert('Sair da Conta', 'Tem certeza de que deseja encerrar a sua sessão?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          try {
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

  const nomeExibicao =
    usuario?.nome || usuarioAtual?.displayName || 'Profissional Lirium';
  const emailExibicao = usuario?.email || usuarioAtual?.email || '';
  const telefoneExibicao = usuario?.telefone || 'Não informado';
  const inicial = nomeExibicao ? nomeExibicao.charAt(0).toUpperCase() : 'P';
  const fotoUri = extrairFotoUri(usuario, usuarioAtual);

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      {carregando ? (
        <ActivityIndicator
          size="large"
          color={tema.accent}
          accessibilityLabel="A carregar perfil"
          style={{ marginTop: 40 }}
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: 96 + tema.espacoExtra, gap: 16 + tema.espacoExtra },
          ]}
        >
          <View
            accessible
            accessibilityLabel={`Perfil de ${nomeExibicao}, ${emailExibicao}`}
            style={styles.avatarArea}
          >
            <View
              style={[
                styles.avatarContainer,
                {
                  backgroundColor: tema.bgSurface,
                  borderColor: tema.accent,
                  borderWidth: 2,
                },
              ]}
            >
              {fotoUri && !erroImagem ? (
                <Image
                  key={`${fotoUri.slice(0, 32)}-${fotoUri.length}-${versaoAuth}`}
                  source={{ uri: fotoUri }}
                  style={styles.avatarImage}
                  resizeMode="cover"
                  onError={() => setErroImagem(true)}
                  accessibilityLabel={`Foto de perfil de ${nomeExibicao}`}
                />
              ) : (
                <Text
                  style={[
                    styles.avatarText,
                    { color: tema.accent, fontSize: tema.fontSize(32) },
                  ]}
                >
                  {inicial}
                </Text>
              )}
            </View>

            <Text
              accessibilityRole="header"
              style={[
                styles.userName,
                { color: tema.textPrimary, fontSize: tema.fontSize(20) },
              ]}
            >
              {nomeExibicao}
            </Text>

            <View
              style={[
                styles.cargoBadge,
                {
                  backgroundColor: tema.accentSoft,
                  borderColor: tema.accentBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.cargoTexto,
                  { color: tema.accent, fontSize: tema.fontSize(11) },
                ]}
              >
                PROFISSIONAL
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.cardDados,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
            ]}
          >
            <View style={styles.linhaDado}>
              <View style={[styles.iconeDado, { backgroundColor: tema.bgElevated }]}>
                <Ionicons name="person-outline" size={20} color={tema.accent} accessible={false} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.labelDado,
                    { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                  ]}
                >
                  Nome completo
                </Text>
                <Text
                  style={[
                    styles.valorDado,
                    { color: tema.textPrimary, fontSize: tema.fontSize(15) },
                  ]}
                >
                  {nomeExibicao}
                </Text>
              </View>
            </View>

            <View style={[styles.divisor, { backgroundColor: tema.borderSubtle }]} />

            <View style={styles.linhaDado}>
              <View style={[styles.iconeDado, { backgroundColor: tema.bgElevated }]}>
                <Ionicons name="call-outline" size={20} color={tema.accent} accessible={false} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.labelDado,
                    { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                  ]}
                >
                  Telefone
                </Text>
                <Text
                  style={[
                    styles.valorDado,
                    { color: tema.textPrimary, fontSize: tema.fontSize(15) },
                  ]}
                >
                  {telefoneExibicao}
                </Text>
              </View>
            </View>

            <View style={[styles.divisor, { backgroundColor: tema.borderSubtle }]} />

            <View style={styles.linhaDado}>
              <View style={[styles.iconeDado, { backgroundColor: tema.bgElevated }]}>
                <Ionicons name="mail-outline" size={20} color={tema.accent} accessible={false} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.labelDado,
                    { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                  ]}
                >
                  E-mail
                </Text>
                <Text
                  style={[
                    styles.valorDado,
                    { color: tema.textPrimary, fontSize: tema.fontSize(15) },
                  ]}
                >
                  {emailExibicao || 'Não informado'}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Editar Perfil"
            style={[
              styles.btnEditar,
              {
                backgroundColor: tema.accent,
                minHeight: tema.minTouchHeight,
              },
            ]}
            onPress={() => router.push('/(profissional)/editar-perfil')}
          >
            <Ionicons name="create-outline" size={20} color={tema.textOnAccent} accessible={false} />
            <Text
              style={[
                styles.btnEditarTexto,
                { color: tema.textOnAccent, fontSize: tema.fontSize(15) },
              ]}
            >
              Editar Perfil
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Sair da Conta"
            style={[
              styles.btnSair,
              {
                backgroundColor: tema.bgSurface,
                borderColor: tema.danger,
                minHeight: tema.minTouchHeight,
              },
            ]}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={20} color={tema.danger} accessible={false} />
            <Text
              style={[
                styles.btnSairTexto,
                { color: tema.danger, fontSize: tema.fontSize(15) },
              ]}
            >
              Sair da Conta
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  avatarArea: {
    alignItems: 'center',
    gap: 8,
  },
  avatarContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontWeight: 'bold',
  },
  userName: {
    fontWeight: 'bold',
    textAlign: 'center',
  },
  cargoBadge: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  cargoTexto: {
    fontWeight: 'bold',
    letterSpacing: 0.6,
  },
  cardDados: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    gap: 14,
  },
  linhaDado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconeDado: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  labelDado: {
    fontWeight: '600',
  },
  valorDado: {
    fontWeight: 'bold',
    marginTop: 2,
  },
  divisor: {
    height: 1,
  },
  btnEditar: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnEditarTexto: {
    fontWeight: 'bold',
  },
  btnSair: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnSairTexto: {
    fontWeight: 'bold',
  },
});