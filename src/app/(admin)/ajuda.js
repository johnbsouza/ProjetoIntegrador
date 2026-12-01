import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { Alert, Linking, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function TelaAjuda() {
  const router = useRouter();
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  async function abrirContatoSuporte() {
    const url = 'mailto:suporte@liriumesmalteria.com?subject=Suporte%20Lirium%20Esmalteria';
    const suportado = await Linking.canOpenURL(url);
    if (suportado) {
      await Linking.openURL(url);
    } else {
      Alert.alert('Suporte Técnico', 'Envie um e-mail para suporte@liriumesmalteria.com.');
    }
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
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
        <Text
          accessibilityRole="header"
          style={[
            styles.titulo,
            { color: tema.textPrimary, fontSize: tema.fontSize(20) },
          ]}
        >
          Ajuda & Suporte
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 88 + tema.espacoExtra, gap: 14 + tema.espacoExtra },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: tema.bgSurface,
              borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
            },
          ]}
        >
          <View style={styles.cardRow}>
            <Ionicons name="book-outline" size={22} color={tema.accent} accessible={false} />
            <Text style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}>
              Guia da Plataforma
            </Text>
          </View>
          {!config.modoCalmo && (
            <Text style={[styles.cardTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Veja como gerenciar agenda, serviços, pacotes, estoque, equipe e níveis de acesso.
            </Text>
          )}
          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Abrir Guia da Plataforma"
            style={[
              styles.btnAcao,
              {
                backgroundColor: tema.bgElevated,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                borderWidth: 1,
                minHeight: tema.minTouchHeight,
              },
            ]}
            onPress={() => router.push('/(admin)/guia')}
          >
            <Text style={[styles.btnTexto, { color: tema.accent, fontSize: tema.fontSize(14) }]}>
              Abrir Guia
            </Text>
            <Ionicons name="arrow-forward" size={16} color={tema.accent} accessible={false} />
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: tema.bgSurface,
              borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
            },
          ]}
        >
          <View style={styles.cardRow}>
            <Ionicons name="mail-outline" size={22} color={tema.accent} accessible={false} />
            <Text style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}>
              Contato Técnico
            </Text>
          </View>
          {!config.modoCalmo && (
            <Text style={[styles.cardTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
              Precisa de apoio com cadastro, permissões no Firestore ou sincronização de dados?
            </Text>
          )}
          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            accessibilityLabel="Entrar em contato com o suporte"
            style={[
              styles.btnAcao,
              {
                backgroundColor: tema.accent,
                minHeight: tema.minTouchHeight,
              },
            ]}
            onPress={abrirContatoSuporte}
          >
            <Text style={[styles.btnTextoPrimario, { color: tema.textOnAccent, fontSize: tema.fontSize(14) }]}>
              Falar com o Suporte
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', marginVertical: 15 },
  menuButton: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  titulo: { fontWeight: 'bold', marginLeft: 12, letterSpacing: 0.4 },
  content: { paddingTop: 4 },
  card: {
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  cardTitulo: { fontWeight: 'bold', flex: 1 },
  cardTexto: { lineHeight: 20 },
  btnAcao: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
    marginTop: 14,
    justifyContent: 'center',
  },
  btnTexto: { fontWeight: 'bold' },
  btnTextoPrimario: { fontWeight: 'bold' },
});