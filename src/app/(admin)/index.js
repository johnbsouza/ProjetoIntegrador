import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const MODULOS = [
  { rota: '/(admin)/agenda', titulo: 'Agenda', desc: 'Atendimentos e horários', icone: 'calendar-outline' },
  { rota: '/(admin)/clientes', titulo: 'Clientes', desc: 'Base e contatos', icone: 'people-outline' },
  { rota: '/(admin)/catalogo-equipe', titulo: 'Catálogo e Equipe', desc: 'Serviços e profissionais', icone: 'layers-outline' },
  { rota: '/(admin)/servicos', titulo: 'Serviços', desc: 'Preços e duração', icone: 'color-palette-outline' },
  { rota: '/(admin)/pacotes', titulo: 'Pacotes', desc: 'Combos especiais', icone: 'gift-outline' },
  { rota: '/(admin)/estoque', titulo: 'Caixa & Estoque', desc: 'Produtos e insumos', icone: 'cube-outline' },
  { rota: '/(admin)/caixa', titulo: 'Caixa', desc: 'Entradas e saídas', icone: 'cash-outline' },
  { rota: '/(admin)/despesas', titulo: 'Despesas', desc: 'Custos operacionais', icone: 'receipt-outline' },
  { rota: '/(admin)/relatorios', titulo: 'Relatórios', desc: 'Indicadores e análise', icone: 'bar-chart-outline' },
  { rota: '/(admin)/gerenciar-usuarios', titulo: 'Acessos', desc: 'Perfis e permissões', icone: 'shield-checkmark-outline' },
];

export default function DashboardAdminScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  const [agendamentos, setAgendamentos] = useState([]);
  const [servicos, setServicos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [caixa, setCaixa] = useState([]);
  const [despesas, setDespesas] = useState([]);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'agendamentos'), (s) =>
      setAgendamentos(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u2 = onSnapshot(collection(db, 'servicos'), (s) =>
      setServicos(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u3 = onSnapshot(collection(db, 'usuarios'), (s) =>
      setUsuarios(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u4 = onSnapshot(collection(db, 'caixa'), (s) =>
      setCaixa(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u5 = onSnapshot(collection(db, 'despesas'), (s) =>
      setDespesas(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  const metricas = useMemo(() => {
    const profissionaisCount = usuarios.filter((u) => u.nivelAcesso === 'profissional').length;
    const entradas = caixa
      .filter((item) => item.tipo !== 'saida')
      .reduce((acc, item) => acc + Number(item.valor || 0), 0);
    const saidasCaixa = caixa
      .filter((item) => item.tipo === 'saida')
      .reduce((acc, item) => acc + Number(item.valor || 0), 0);
    const totalDespesas = despesas.reduce((acc, item) => acc + Number(item.valor || 0), 0);
    const saldoLiquido = entradas - saidasCaixa - totalDespesas;

    return {
      agendamentosCount: agendamentos.length,
      servicosCount: servicos.length,
      profissionaisCount,
      saldoLiquido,
    };
  }, [agendamentos, servicos, usuarios, caixa, despesas]);

  const bordaPadrao = config.altoContraste ? tema.accentBorder : tema.borderSubtle;
  const saldoPositivo = metricas.saldoLiquido >= 0;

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
            Lirium Esmalteria
          </Text>
          {!config.modoCalmo && (
            <Text style={[styles.subtituloTopo, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
              Painel administrativo
            </Text>
          )}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 88 + tema.espacoExtra, gap: 16 + tema.espacoExtra },
        ]}
      >
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: tema.bgSurface,
              borderColor: saldoPositivo ? tema.accentBorder : tema.danger,
            },
          ]}
        >
          <View style={styles.heroTopo}>
            <View style={styles.heroBadgeRow}>
              <View style={[styles.heroIconeBox, { backgroundColor: tema.bgElevated }]}>
                <Ionicons name="trending-up-outline" size={18} color={tema.accent} accessible={false} />
              </View>
              <Text style={[styles.heroLabel, { color: tema.textSecondary, fontSize: tema.fontSize(13) }]}>
                Balanço Líquido
              </Text>
            </View>

            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: saldoPositivo ? tema.bgElevated : tema.dangerSoft,
                },
              ]}
            >
              <Text
                style={{
                  color: saldoPositivo ? tema.accent : tema.danger,
                  fontSize: tema.fontSize(11),
                  fontWeight: '700',
                }}
              >
                {saldoPositivo ? 'Positivo' : 'Atenção'}
              </Text>
            </View>
          </View>

          <Text
            style={[
              styles.heroValor,
              {
                color: saldoPositivo ? tema.accent : tema.danger,
                fontSize: tema.fontSize(28),
              },
            ]}
          >
            R$ {metricas.saldoLiquido.toFixed(2).replace('.', ',')}
          </Text>
        </View>

        <View style={styles.metricasStrip}>
          <View style={[styles.metricPill, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
            <Text style={[styles.metricNum, { color: tema.textPrimary, fontSize: tema.fontSize(19) }]}>
              {metricas.agendamentosCount}
            </Text>
            <Text style={[styles.metricTxt, { color: tema.textSecondary, fontSize: tema.fontSize(11) }]}>
              Agendamentos
            </Text>
          </View>

          <View style={[styles.metricPill, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
            <Text style={[styles.metricNum, { color: tema.textPrimary, fontSize: tema.fontSize(19) }]}>
              {metricas.servicosCount}
            </Text>
            <Text style={[styles.metricTxt, { color: tema.textSecondary, fontSize: tema.fontSize(11) }]}>
              Serviços
            </Text>
          </View>

          <View style={[styles.metricPill, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
            <Text style={[styles.metricNum, { color: tema.textPrimary, fontSize: tema.fontSize(19) }]}>
              {metricas.profissionaisCount}
            </Text>
            <Text style={[styles.metricTxt, { color: tema.textSecondary, fontSize: tema.fontSize(11) }]}>
              Equipe
            </Text>
          </View>
        </View>

        <View style={styles.secaoHeader}>
          <Text style={[styles.secaoTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(15) }]}>
            Módulos do Sistema
          </Text>
          <Text style={{ color: tema.textSecondary, fontSize: tema.fontSize(12) }}>
            {MODULOS.length} áreas
          </Text>
        </View>

        <View style={styles.gridBento}>
          {MODULOS.map((item) => (
            <TouchableOpacity
              key={item.rota}
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ${item.titulo}`}
              activeOpacity={0.8}
              style={[
                styles.bentoCard,
                {
                  backgroundColor: tema.bgSurface,
                  borderColor: bordaPadrao,
                  minHeight: Math.max(96, tema.minTouchHeight),
                },
              ]}
              onPress={() => router.push(item.rota)}
            >
              <View style={styles.bentoTopo}>
                <View style={[styles.bentoIcone, { backgroundColor: tema.bgElevated }]}>
                  <Ionicons name={item.icone} size={20} color={tema.accent} accessible={false} />
                </View>
                <Ionicons name="open-outline" size={15} color={tema.textMuted} accessible={false} />
              </View>

              <View>
                <Text
                  numberOfLines={1}
                  style={[styles.bentoTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}
                >
                  {item.titulo}
                </Text>
                {!config.modoCalmo && (
                  <Text
                    numberOfLines={1}
                    style={[styles.bentoDesc, { color: tema.textSecondary, fontSize: tema.fontSize(11) }]}
                  >
                    {item.desc}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', marginVertical: 14 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  headerTextos: { flex: 1, marginLeft: 12 },
  tituloTopo: { fontWeight: 'bold', letterSpacing: 0.3 },
  subtituloTopo: { marginTop: 2 },
  content: { paddingTop: 2 },
  heroCard: {
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
  },
  heroTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroIconeBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLabel: { fontWeight: '600' },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroValor: {
    fontWeight: 'bold',
    marginTop: 12,
    letterSpacing: -0.4,
  },
  metricasStrip: {
    flexDirection: 'row',
    gap: 10,
  },
  metricPill: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  metricNum: { fontWeight: 'bold' },
  metricTxt: { marginTop: 2 },
  secaoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  secaoTitulo: { fontWeight: 'bold' },
  gridBento: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  bentoCard: {
    width: '48.3%',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'space-between',
    gap: 12,
  },
  bentoTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bentoIcone: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoTitulo: { fontWeight: '700' },
  bentoDesc: { marginTop: 2 },
});