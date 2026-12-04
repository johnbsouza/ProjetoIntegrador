import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useNavigation, useRouter } from 'expo-router';
import { onAuthStateChanged, updateProfile } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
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
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

function formatarTelefone(valor) {
  const digitos = String(valor || '').replace(/\D/g, '').slice(0, 11);
  if (digitos.length <= 2) return digitos ? `(${digitos}` : '';
  if (digitos.length <= 6) return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

function normalizarImagemExibicao(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return null;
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

export default function TelaEditarPerfilAdmin() {
  const navigation = useNavigation();
  const router = useRouter();
  const { tema, config } = useAcessibilidade();

  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [docIdUsuario, setDocIdUsuario] = useState(null);

  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cargo, setCargo] = useState('Administrador(a)');
  const [bio, setBio] = useState('');
  const [fotoPerfil, setFotoPerfil] = useState(null);
  const [fotoAlterada, setFotoAlterada] = useState(false);

  const [estadoInicial, setEstadoInicial] = useState({
    nome: '',
    telefone: '',
    cargo: 'Administrador(a)',
    bio: '',
    fotoPerfil: null,
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setCarregando(false);
        return;
      }

      setEmail(user.email || '');

      try {
        let idEncontrado = user.uid;
        let dados = {};

        const snapDireto = await getDoc(doc(db, 'usuarios', user.uid));
        if (snapDireto.exists()) {
          dados = snapDireto.data();
        } else if (user.email) {
          const qEmail = query(
            collection(db, 'usuarios'),
            where('email', '==', user.email)
          );
          const snapEmail = await getDocs(qEmail);
          if (!snapEmail.empty) {
            idEncontrado = snapEmail.docs[0].id;
            dados = snapEmail.docs[0].data();
          }
        }

        setDocIdUsuario(idEncontrado);

        const fotoSalva = normalizarImagemExibicao(
          dados.fotoPerfil || dados.fotoUrl || dados.fotoURL || dados.avatar || null
        );

        const inicial = {
          nome: dados.nome || user.displayName || '',
          telefone: formatarTelefone(dados.telefone || dados.whatsapp || ''),
          cargo: dados.cargo || 'Administrador(a)',
          bio: dados.bio || dados.observacoes || '',
          fotoPerfil: fotoSalva,
        };

        setNome(inicial.nome);
        setTelefone(inicial.telefone);
        setCargo(inicial.cargo);
        setBio(inicial.bio);
        setFotoPerfil(inicial.fotoPerfil);
        setFotoAlterada(false);
        setEstadoInicial(inicial);
      } catch (error) {
        console.error('Erro ao carregar perfil:', error);
        Alert.alert('Erro', 'Não foi possível carregar os dados do perfil.');
      } finally {
        setCarregando(false);
      }
    });

    return () => unsub();
  }, []);

  const temAlteracoes = useMemo(() => {
    return (
      fotoAlterada ||
      nome.trim() !== estadoInicial.nome.trim() ||
      telefone !== estadoInicial.telefone ||
      cargo.trim() !== estadoInicial.cargo.trim() ||
      bio.trim() !== estadoInicial.bio.trim() ||
      fotoPerfil !== estadoInicial.fotoPerfil
    );
  }, [fotoAlterada, nome, telefone, cargo, bio, fotoPerfil, estadoInicial]);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  function aplicarAssetImagem(asset) {
    if (!asset) return;
    if (asset.base64) {
      const mime = asset.mimeType || 'image/jpeg';
      setFotoPerfil(`data:${mime};base64,${asset.base64}`);
      setFotoAlterada(true);
    } else if (asset.uri) {
      setFotoPerfil(asset.uri);
      setFotoAlterada(true);
    }
  }

  async function escolherFotoDaGaleria() {
    const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissao.granted) {
      Alert.alert('Permissão necessária', 'Permita o acesso às fotos para alterar o avatar.');
      return;
    }

    const resultado = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.35,
      base64: true,
    });

    if (!resultado.canceled && resultado.assets?.[0]) {
      aplicarAssetImagem(resultado.assets[0]);
    }
  }

  async function tirarFotoComCamera() {
    const permissao = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissao.granted) {
      Alert.alert('Permissão necessária', 'Permita o acesso à câmera para tirar uma foto.');
      return;
    }

    const resultado = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.35,
      base64: true,
    });

    if (!resultado.canceled && resultado.assets?.[0]) {
      aplicarAssetImagem(resultado.assets[0]);
    }
  }

  function abrirOpcoesFoto() {
    const opcoes = [
      { text: 'Escolher da galeria', onPress: escolherFotoDaGaleria },
      { text: 'Tirar foto', onPress: tirarFotoComCamera },
    ];

    if (fotoPerfil) {
      opcoes.push({
        text: 'Remover foto',
        style: 'destructive',
        onPress: () => {
          setFotoPerfil(null);
          setFotoAlterada(true);
        },
      });
    }

    opcoes.push({ text: 'Cancelar', style: 'cancel' });

    Alert.alert('Foto de Perfil', 'Escolha como deseja atualizar sua imagem:', opcoes);
  }

  async function salvarAlteracoes() {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert('Sessão expirada', 'Inicie sessão novamente para guardar as alterações.');
      return;
    }

    if (!nome.trim()) {
      Alert.alert('Nome obrigatório', 'Preencha o seu nome antes de guardar.');
      return;
    }

    if (fotoPerfil && fotoPerfil.length > 900000) {
      Alert.alert(
        'Imagem muito grande',
        'A foto escolhida ficou muito pesada. Selecione outra ou recorte mais perto do rosto.'
      );
      return;
    }

    setSalvando(true);
    try {
      const telefoneLimpo = telefone.replace(/\D/g, '');
      const idDestino = docIdUsuario || user.uid;

      const dadosAtualizados = {
        uid: user.uid,
        email: user.email || email,
        nome: nome.trim(),
        telefone: telefoneLimpo,
        whatsapp: telefoneLimpo,
        cargo: cargo.trim() || 'Administrador(a)',
        bio: bio.trim(),
        fotoPerfil: fotoPerfil || null,
        atualizadoEm: serverTimestamp(),
      };

      await setDoc(doc(db, 'usuarios', idDestino), dadosAtualizados, { merge: true });

      try {
        await updateProfile(user, { displayName: dadosAtualizados.nome });
      } catch {}

      const novoEstado = {
        nome: dadosAtualizados.nome,
        telefone: formatarTelefone(telefoneLimpo),
        cargo: dadosAtualizados.cargo,
        bio: dadosAtualizados.bio,
        fotoPerfil: fotoPerfil || null,
      };

      setFotoAlterada(false);
      setEstadoInicial(novoEstado);

      Alert.alert('Sucesso', 'Perfil atualizado na Lirium Esmalteria.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error) {
      console.error('Erro ao guardar perfil:', error);
      const detalhe = error?.code ? ` (${error.code})` : '';
      Alert.alert('Erro', `Não foi possível guardar as alterações do perfil${detalhe}.`);
    } finally {
      setSalvando(false);
    }
  }

  const bordaPadrao = config.altoContraste ? tema.accentBorder : tema.borderSubtle;
  const inicial = (nome || email || 'A').charAt(0).toUpperCase();

  return (
    <SafeAreaView style={[styles.tela, { backgroundColor: tema.bgPrimary }]}>
      <StatusBar barStyle="light-content" backgroundColor={tema.bgPrimary} translucent />

      <View style={styles.header}>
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

        <View style={styles.headerTextos}>
          <Text
            accessibilityRole="header"
            style={[styles.tituloTopo, { color: tema.textPrimary, fontSize: tema.fontSize(20) }]}
          >
            Editar Perfil
          </Text>
          {!config.modoCalmo && (
            <Text style={[styles.subtituloTopo, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
              Lirium Esmalteria • Conta administrativa
            </Text>
          )}
        </View>

        {temAlteracoes && (
          <View style={[styles.badgePendente, { backgroundColor: tema.bgElevated, borderColor: tema.accent }]}>
            <Text style={{ color: tema.accent, fontSize: tema.fontSize(11), fontWeight: '700' }}>
              Não salvo
            </Text>
          </View>
        )}
      </View>

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 48 }} />
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.conteudo,
              { paddingBottom: 100 + tema.espacoExtra, gap: 14 + tema.espacoExtra },
            ]}
          >
            <View style={[styles.avatarCard, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                accessibilityLabel="Alterar foto de perfil"
                onPress={abrirOpcoesFoto}
                style={styles.avatarWrapper}
              >
                <View
                  style={[
                    styles.avatarCirculo,
                    { backgroundColor: tema.bgElevated, borderColor: tema.accent },
                  ]}
                >
                  {fotoPerfil ? (
                    <Image source={{ uri: fotoPerfil }} style={styles.avatarImagem} />
                  ) : (
                    <Text style={[styles.avatarInicial, { color: tema.accent, fontSize: tema.fontSize(28) }]}>
                      {inicial}
                    </Text>
                  )}
                </View>
                <View style={[styles.cameraBadge, { backgroundColor: tema.accent, borderColor: tema.bgSurface }]}>
                  <Ionicons name="camera" size={15} color={tema.textOnAccent} accessible={false} />
                </View>
              </TouchableOpacity>

              <View style={styles.avatarAcoes}>
                <TouchableOpacity
                  hitSlop={tema.hitSlopPadrao}
                  accessibilityRole="button"
                  onPress={abrirOpcoesFoto}
                >
                  <Text style={[styles.linkAlterarFoto, { color: tema.accent, fontSize: tema.fontSize(14) }]}>
                    Alterar foto
                  </Text>
                </TouchableOpacity>

                {fotoPerfil && (
                  <TouchableOpacity
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    onPress={() => {
                      setFotoPerfil(null);
                      setFotoAlterada(true);
                    }}
                  >
                    <Text style={{ color: tema.danger, fontSize: tema.fontSize(12), fontWeight: '600' }}>
                      Remover foto
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <View style={[styles.formCard, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
              <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(13) }]}>
                Nome
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: tema.bgElevated,
                    color: tema.textPrimary,
                    borderColor: bordaPadrao,
                    fontSize: tema.fontSize(15),
                    minHeight: Math.max(46, tema.minTouchHeight),
                  },
                ]}
                placeholder="Seu nome completo"
                placeholderTextColor={tema.textMuted}
                value={nome}
                onChangeText={setNome}
              />

              <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(13) }]}>
                Telefone / WhatsApp
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: tema.bgElevated,
                    color: tema.textPrimary,
                    borderColor: bordaPadrao,
                    fontSize: tema.fontSize(15),
                    minHeight: Math.max(46, tema.minTouchHeight),
                  },
                ]}
                placeholder="(11) 99999-9999"
                placeholderTextColor={tema.textMuted}
                keyboardType="phone-pad"
                value={telefone}
                onChangeText={(txt) => setTelefone(formatarTelefone(txt))}
              />

              <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(13) }]}>
                Cargo / Função
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: tema.bgElevated,
                    color: tema.textPrimary,
                    borderColor: bordaPadrao,
                    fontSize: tema.fontSize(15),
                    minHeight: Math.max(46, tema.minTouchHeight),
                  },
                ]}
                placeholder="Ex.: Administrador(a)"
                placeholderTextColor={tema.textMuted}
                value={cargo}
                onChangeText={setCargo}
              />

              <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(13) }]}>
                E-mail da conta
              </Text>
              <View
                style={[
                  styles.inputSomenteLeitura,
                  {
                    backgroundColor: tema.bgPrimary,
                    borderColor: tema.borderSubtle,
                    minHeight: Math.max(46, tema.minTouchHeight),
                  },
                ]}
              >
                <Ionicons name="mail-outline" size={17} color={tema.textMuted} accessible={false} />
                <Text
                  numberOfLines={1}
                  style={{ color: tema.textSecondary, fontSize: tema.fontSize(14), flex: 1 }}
                >
                  {email || 'Sem e-mail vinculado'}
                </Text>
              </View>

              <Text style={[styles.label, { color: tema.textPrimary, fontSize: tema.fontSize(13) }]}>
                Observações / Bio
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.inputBio,
                  {
                    backgroundColor: tema.bgElevated,
                    color: tema.textPrimary,
                    borderColor: bordaPadrao,
                    fontSize: tema.fontSize(14),
                    minHeight: Math.max(84, tema.minTouchHeight),
                  },
                ]}
                placeholder="Notas internas ou apresentação do perfil..."
                placeholderTextColor={tema.textMuted}
                multiline
                maxLength={240}
                value={bio}
                onChangeText={setBio}
              />
              {!config.modoCalmo && (
                <Text style={[styles.contadorBio, { color: tema.textMuted, fontSize: tema.fontSize(11) }]}>
                  {bio.length}/240 caracteres
                </Text>
              )}
            </View>

            <TouchableOpacity
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              accessibilityLabel="Salvar alterações do perfil"
              activeOpacity={0.85}
              disabled={salvando}
              style={[
                styles.btnSalvar,
                {
                  backgroundColor: tema.accent,
                  minHeight: Math.max(50, tema.minTouchHeight),
                  opacity: salvando ? 0.7 : 1,
                },
              ]}
              onPress={salvarAlteracoes}
            >
              {salvando ? (
                <ActivityIndicator color={tema.textOnAccent} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={20} color={tema.textOnAccent} accessible={false} />
                  <Text style={[styles.btnSalvarTexto, { color: tema.textOnAccent, fontSize: tema.fontSize(15) }]}>
                    Salvar Alterações
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 18 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 12,
  },
  menuButton: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  headerTextos: { flex: 1, marginLeft: 10 },
  tituloTopo: { fontWeight: 'bold', letterSpacing: 0.3 },
  subtituloTopo: { marginTop: 2 },
  badgePendente: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  conteudo: { paddingTop: 4 },
  avatarCard: {
    alignItems: 'center',
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarCirculo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImagem: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  avatarInicial: {
    fontWeight: 'bold',
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarAcoes: {
    alignItems: 'center',
    gap: 6,
  },
  linkAlterarFoto: {
    fontWeight: '700',
  },
  formCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  label: {
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 4,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
  },
  inputSomenteLeitura: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  inputBio: {
    textAlignVertical: 'top',
    marginBottom: 4,
  },
  contadorBio: {
    textAlign: 'right',
  },
  btnSalvar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 20,
  },
  btnSalvarTexto: {
    fontWeight: 'bold',
  },
});