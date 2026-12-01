import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const SECOES_GUIA = [
  {
    titulo: '1. Agenda & Atendimentos',
    descricao: 'Acompanhe os agendamentos e atualize os status entre pendente, confirmado, concluído e cancelado.',
  },
  {
    titulo: '2. Serviços & Pacotes',
    descricao: 'Cadastre, edite ou remova serviços avulsos (com preço e duração) e pacotes promocionais.',
  },
  {
    titulo: '3. Caixa, Estoque & Despesas',
    descricao: 'Controle entradas e saídas no caixa, quantidades em estoque e despesas operacionais.',
  },
  {
    titulo: '4. Equipe & Controle de Acessos',
    descricao: 'Defina porcentagens de comissão das profissionais e gerencie os perfis de acesso dos usuários.',
  },
];

export default function TelaGuiaAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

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
        <Text
          accessibilityRole="header"
          style={[styles.tituloTopo, { color: tema.textPrimary, fontSize: tema.fontSize(20) }]}
        >
          Guia do Administrador
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 88 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
        ]}
      >
        {SECOES_GUIA.map((secao) => (
          <View
            key={secao.titulo}
            style={[
              styles.card,
              {
                backgroundColor: tema.bgSurface,
                borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.cardTitulo, { color: tema.accent, fontSize: tema.fontSize(16) }]}>
              {secao.titulo}
            </Text>
            {!config.modoCalmo && (
              <Text style={[styles.cardTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
                {secao.descricao}
              </Text>
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', marginVertical: 15 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  tituloTopo: { fontWeight: 'bold', marginLeft: 12, letterSpacing: 0.4 },
  content: { paddingTop: 4 },
  card: { padding: 18, borderRadius: 16, borderWidth: 1 },
  cardTitulo: { fontWeight: 'bold', marginBottom: 6 },
  cardTexto: { lineHeight: 20 },
});