import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const MAX_BASE64_CHARS = 750000;

function formatarTelefoneInput(valor) {
  const digitos = String(valor || '').replace(/\D/g, '').slice(0, 11);
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

function montarDataUriBase64(base64Str) {
  if (!base64Str) return '';
  const limpo = String(base64Str).trim();
  if (limpo.startsWith('data:image/')) return limpo;
  return `data:image/jpeg;base64,${limpo}`;
}

export default function EditarPerfilProfissionalScreen() {
  const router = useRouter();
  const { tema, config } = useAcessibilidade();

  const [usuarioAtual, setUsuarioAtual] = useState(() => auth.currentUser);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState(auth.currentUser?.email || '');
  const [telefone, setTelefone] = useState('');
  const [fotoBase64, setFotoBase64] = useState('');
  const [erroFoto, setErroFoto] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAtual(user);
      if (user?.email) {
        setEmail((prev) => prev || user.email);
      }
      if (!user) {
        setCarregando(false);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    let ativo = true;

    async function carregarDados() {
      const uid = usuarioAtual?.uid;
      if (!uid) {
        setCarregando(false);
        return;
      }

      try {
        setEmail(usuarioAtual?.email || '');
        const userDoc = await getDoc(doc(db, 'usuarios', uid));
        if (ativo && userDoc.exists()) {
          const data = userDoc.data();
          setNome(data.nome || '');
          setTelefone(
            data.telefone !== undefined ? formatarTelefoneInput(String(data.telefone)) : ''
          );
          const fotoSalva =
            data.fotoPerfil ||
            data.fotoUrl ||
            data.fotoURL ||
            data.foto ||
            '';
          setFotoBase64(fotoSalva);
          setErroFoto(false);
        }
      } catch (error) {
        console.error('Erro ao carregar dados:', error);
      } finally {
        if (ativo) setCarregando(false);
      }
    }

    carregarDados();
    return () => {
      ativo = false;
    };
  }, [usuarioAtual?.uid, usuarioAtual?.email]);

  async function escolherFoto() {
    try {
      const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissao.granted) {
        Alert.alert(
          'Permissão negada',
          'Precisamos de acesso à galeria para definir a foto de perfil.'
        );
        return;
      }

      const mediaTypeImages = ImagePicker.MediaType?.Images ?? 'images';

      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: [mediaTypeImages],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.25,
        base64: true,
      });

      const asset = !resultado.canceled ? resultado.assets?.[0] : null;
      if (!asset) return;

      if (asset.base64) {
        const imagemUri = montarDataUriBase64(asset.base64);
        if (imagemUri.length > MAX_BASE64_CHARS) {
          Alert.alert(
            'Imagem muito grande',
            'Escolha uma foto menor ou recorte uma área mais fechada para caber no perfil.'
          );
          return;
        }
        setErroFoto(false);
        setFotoBase64(imagemUri);
      } else if (asset.uri) {
        setErroFoto(false);
        setFotoBase64(asset.uri);
      }
    } catch (error) {
      console.error('Erro ao abrir galeria:', error);
      Alert.alert('Erro', 'Não foi possível selecionar a imagem.');
    }
  }

  async function handleSalvar() {
    const nomeLimpo = nome.trim();
    const telefoneLimpo = telefone.trim();

    if (!nomeLimpo) {
      Alert.alert('Atenção', 'O campo Nome Completo não pode estar em branco.');
      return;
    }

    const uid = usuarioAtual?.uid;
    if (!uid) {
      Alert.alert('Erro', 'Utilizador não autenticado.');
      return;
    }

    if (fotoBase64.startsWith('data:image/') && fotoBase64.length > MAX_BASE64_CHARS) {
      Alert.alert(
        'Imagem muito grande',
        'A imagem selecionada excede o limite de tamanho para guardar no perfil.'
      );
      return;
    }

    setSalvando(true);
    try {
      await updateDoc(doc(db, 'usuarios', uid), {
        nome: nomeLimpo,
        telefone: telefoneLimpo,
        fotoPerfil: fotoBase64 || '',
        fotoUrl: fotoBase64 || '',
        atualizadoEm: serverTimestamp(),
      });

      Alert.alert('Sucesso', 'Perfil atualizado com sucesso!', [
        { text: 'OK', onPress: () => router.replace('/(profissional)/perfil') },
      ]);
    } catch (error) {
      console.error('Erro ao atualizar perfil:', error);
      Alert.alert(
        'Erro',
        'Não foi possível guardar as alterações. A imagem pode ser muito pesada.'
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      {carregando ? (
        <ActivityIndicator
          size="large"
          color={tema.accent}
          accessibilityLabel="A carregar dados do perfil"
          style={{ marginTop: 40 }}
        />
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: 96 + tema.espacoExtra },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.avatarSection, { marginBottom: 20 + tema.espacoExtra }]}>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                accessibilityLabel="Alterar foto de perfil"
                onPress={escolherFoto}
                style={styles.avatarWrapper}
                activeOpacity={0.85}
              >
                {fotoBase64 && !erroFoto ? (
                  <Image
                    source={{ uri: fotoBase64 }}
                    resizeMode="cover"
                    onError={() => setErroFoto(true)}
                    style={[styles.avatarImage, { borderColor: tema.accent, borderWidth: 2 }]}
                  />
                ) : (
                  <View style={[styles.avatarPlaceholder, { backgroundColor: tema.accent }]}>
                    <Ionicons name="camera" size={28} color={tema.textOnAccent} accessible={false} />
                  </View>
                )}
                <View
                  style={[
                    styles.cameraIconBadge,
                    {
                      backgroundColor: tema.bgSurface,
                      borderColor: tema.bgPrimary,
                    },
                  ]}
                >
                  <Ionicons name="pencil" size={14} color={tema.textPrimary} accessible={false} />
                </View>
              </TouchableOpacity>
              {!config.modoCalmo && (
                <Text
                  style={[
                    styles.mudarFotoText,
                    { color: tema.accent, fontSize: tema.fontSize(13) },
                  ]}
                >
                  Alterar foto de perfil
                </Text>
              )}
            </View>

            <View
              style={[
                styles.formCard,
                {
                  backgroundColor: tema.bgSurface,
                  borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  marginBottom: 22 + tema.espacoExtra,
                },
              ]}
            >
              <Text
                style={[
                  styles.label,
                  { color: tema.accent, fontSize: tema.fontSize(13) },
                ]}
              >
                Nome Completo
              </Text>
              <View
                style={[
                  styles.inputBox,
                  {
                    backgroundColor: tema.bgElevated,
                    borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                    minHeight: tema.minTouchHeight,
                    marginBottom: 14 + tema.espacoExtra,
                  },
                ]}
              >
                <Ionicons name="person-outline" size={18} color={tema.accent} accessible={false} />
                <TextInput
                  accessibilityLabel="Nome Completo"
                  style={[
                    styles.input,
                    { color: tema.textPrimary, fontSize: tema.fontSize(15) },
                  ]}
                  value={nome}
                  onChangeText={setNome}
                  placeholder="Digite o seu nome completo"
                  placeholderTextColor={tema.textMuted}
                />
              </View>

              <Text
                style={[
                  styles.label,
                  { color: tema.accent, fontSize: tema.fontSize(13) },
                ]}
              >
                E-mail (Leitura)
              </Text>
              <View
                style={[
                  styles.inputBox,
                  {
                    backgroundColor: tema.bgElevated,
                    borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                    minHeight: tema.minTouchHeight,
                    marginBottom: 14 + tema.espacoExtra,
                    opacity: 0.65,
                  },
                ]}
              >
                <Ionicons name="mail-outline" size={18} color={tema.accent} accessible={false} />
                <TextInput
                  accessibilityLabel="E-mail, apenas leitura"
                  accessibilityState={{ disabled: true }}
                  style={[
                    styles.input,
                    { color: tema.textPrimary, fontSize: tema.fontSize(15) },
                  ]}
                  value={email}
                  editable={false}
                  keyboardType="email-address"
                  placeholderTextColor={tema.textMuted}
                />
              </View>

              <Text
                style={[
                  styles.label,
                  { color: tema.accent, fontSize: tema.fontSize(13) },
                ]}
              >
                Telefone
              </Text>
              <View
                style={[
                  styles.inputBox,
                  {
                    backgroundColor: tema.bgElevated,
                    borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                    minHeight: tema.minTouchHeight,
                  },
                ]}
              >
                <Ionicons name="call-outline" size={18} color={tema.accent} accessible={false} />
                <TextInput
                  accessibilityLabel="Telefone"
                  style={[
                    styles.input,
                    { color: tema.textPrimary, fontSize: tema.fontSize(15) },
                  ]}
                  value={telefone}
                  onChangeText={(texto) => setTelefone(formatarTelefoneInput(texto))}
                  keyboardType="phone-pad"
                  placeholder="(11) 99999-9999"
                  placeholderTextColor={tema.textMuted}
                />
              </View>
            </View>

            <TouchableOpacity
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              accessibilityLabel={salvando ? 'A guardar alterações' : 'Guardar Alterações'}
              accessibilityState={{ disabled: salvando, busy: salvando }}
              style={[
                styles.saveButton,
                {
                  backgroundColor: tema.accent,
                  minHeight: tema.minTouchHeight,
                  justifyContent: 'center',
                },
                salvando && { opacity: 0.6 },
              ]}
              onPress={handleSalvar}
              disabled={salvando}
            >
              {salvando ? (
                <ActivityIndicator color={tema.textOnAccent} />
              ) : (
                <Text
                  style={[
                    styles.saveButtonText,
                    { color: tema.textOnAccent, fontSize: tema.fontSize(16) },
                  ]}
                >
                  Guardar Alterações
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16 },
  avatarSection: { alignItems: 'center' },
  avatarWrapper: { position: 'relative', width: 96, height: 96, borderRadius: 48 },
  avatarImage: { width: 96, height: 96, borderRadius: 48 },
  avatarPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
  },
  mudarFotoText: { fontWeight: 'bold', marginTop: 8 },
  formCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
  },
  label: { fontWeight: 'bold', marginBottom: 8 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  input: { flex: 1, paddingVertical: 12 },
  saveButton: { borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  saveButtonText: { fontWeight: 'bold' },
});