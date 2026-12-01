import { useRouter } from 'expo-router';
import { onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BotaoAcessibilidade from '../components/BotaoAcessibilidade';
import { auth, db } from '../config/firebase';
import { useAcessibilidade } from '../context/AcessibilidadeContext';

export default function LoginTela() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const { tema } = useAcessibilidade();

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [verificandoSessao, setVerificandoSessao] = useState(true);

  const bgDark = tema?.bgDark || '#272A27';
  const accent = tema?.accent || '#FF98B9';

  const isTelaCompacta = height < 700 || width < 360;
  const logoSize = Math.min(Math.max(width * 0.34, 108), isTelaCompacta ? 116 : 140);
  const cardMaxWidth = Math.min(width - 40, 440);
  const horizontalPadding = width < 360 ? 18 : 24;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setVerificandoSessao(false);
        setCarregando(false);
      }
    });

    return () => unsubscribe();
  }, []);

  async function validarPerfilExistente(uid) {
    try {
      await getDoc(doc(db, 'usuarios', uid));
    } catch (error) {
      console.error('Erro ao buscar perfil do utilizador:', error);
    }
  }

  async function handleLogin() {
    if (!email.trim() || !senha.trim()) {
      Alert.alert('Campos Obrigatórios', 'Por favor, preencha o e-mail e a palavra-passe.');
      return;
    }

    setCarregando(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), senha);
      await validarPerfilExistente(userCredential.user.uid);
    } catch (error) {
      console.error('Erro no login:', error);
      let mensagem = 'Falha ao realizar login. Verifique as suas credenciais.';

      if (
        error.code === 'auth/user-not-found' ||
        error.code === 'auth/wrong-password' ||
        error.code === 'auth/invalid-credential'
      ) {
        mensagem = 'E-mail ou palavra-passe incorretos.';
      } else if (error.code === 'auth/invalid-email') {
        mensagem = 'O formato do e-mail é inválido.';
      }

      Alert.alert('Erro de Acesso', mensagem);
      setCarregando(false);
    }
  }

  if (verificandoSessao) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: bgDark }]}>
        <ActivityIndicator size="large" color={accent} />
        <Text style={styles.loadingText}>A carregar Lirium Esmalteria...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['top', 'bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={bgDark} />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: horizontalPadding,
              paddingVertical: isTelaCompacta ? 16 : 28,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* LOGO E TÍTULOS DA MARCA */}
          <View
            style={[
              styles.headerContainer,
              { marginBottom: isTelaCompacta ? 18 : 28 },
            ]}
          >
            <View
              style={[
                styles.logoCircleGlow,
                {
                  width: logoSize,
                  height: logoSize,
                  borderRadius: logoSize / 2,
                  borderColor: accent,
                  shadowColor: accent,
                  marginBottom: isTelaCompacta ? 12 : 18,
                },
              ]}
            >
              <Image
                source={require('../../assets/images/logo.png')}
                style={styles.logoImage}
                resizeMode="cover"
              />
            </View>

            <Text
              style={[
                styles.brandTitle,
                {
                  color: accent,
                  fontSize: isTelaCompacta ? 24 : 28,
                  letterSpacing: width < 360 ? 4 : 6,
                },
              ]}
            >
              L I R I U M
            </Text>
            <Text style={styles.brandSubtitle}>ESMALTERIA</Text>
          </View>

          {/* CARD CENTRALIZADO COM FORMULÁRIO */}
          <View
            style={[
              styles.cardContainer,
              {
                width: '100%',
                maxWidth: cardMaxWidth,
                padding: isTelaCompacta ? 18 : 24,
              },
            ]}
          >
            <TextInput
              style={[styles.input, isTelaCompacta && styles.inputCompact]}
              placeholder="E-mail"
              placeholderTextColor="rgba(255, 255, 255, 0.4)"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />

            <TextInput
              style={[styles.input, isTelaCompacta && styles.inputCompact]}
              placeholder="Palavra-passe"
              placeholderTextColor="rgba(255, 255, 255, 0.4)"
              secureTextEntry
              value={senha}
              onChangeText={setSenha}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            <TouchableOpacity
              style={[
                styles.loginButton,
                {
                  backgroundColor: accent,
                  shadowColor: accent,
                  height: isTelaCompacta ? 48 : 52,
                },
                carregando && { opacity: 0.7 },
              ]}
              onPress={handleLogin}
              disabled={carregando}
              activeOpacity={0.85}
            >
              {carregando ? (
                <ActivityIndicator color="#1E201E" />
              ) : (
                <Text style={styles.loginButtonText}>Entrar</Text>
              )}
            </TouchableOpacity>

            {/* LINKS DE AÇÃO NO CARD */}
            <View style={styles.linksRow}>
              <TouchableOpacity
                onPress={() => router.push('/esqueci-senha')}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Text style={[styles.linkText, { color: accent }]}>Esqueceu a senha?</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/cadastro')}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Text style={[styles.linkTextBold, { color: accent }]}>Cadastre-se</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <BotaoAcessibilidade />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#272A27',
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#272A27',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingText: {
    color: '#D1D1D1',
    marginTop: 15,
    fontSize: 14,
    textAlign: 'center',
  },
  headerContainer: {
    alignItems: 'center',
  },
  logoCircleGlow: {
    backgroundColor: '#3D403D',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 15,
    elevation: 10,
    overflow: 'hidden',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontWeight: '300',
    marginBottom: 4,
    textAlign: 'center',
  },
  brandSubtitle: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.6)',
    letterSpacing: 3,
    fontWeight: '400',
    textAlign: 'center',
  },
  cardContainer: {
    backgroundColor: '#383B38',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  input: {
    backgroundColor: '#464946',
    borderRadius: 14,
    height: 52,
    paddingHorizontal: 16,
    color: '#FFF',
    fontSize: 15,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  inputCompact: {
    height: 48,
    marginBottom: 10,
    fontSize: 14,
  },
  loginButton: {
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButtonText: {
    color: '#1E201E',
    fontSize: 16,
    fontWeight: 'bold',
  },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 4,
  },
  linkText: {
    fontSize: 13,
  },
  linkTextBold: {
    fontSize: 13,
    fontWeight: 'bold',
  },
});