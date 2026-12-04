import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRouter } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BotaoAcessibilidade from '../../components/BotaoAcessibilidade';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import { normalizarTexto } from '../../utils/agendaLirium';

const MODULOS_SISTEMA = [
  {
    id: 'agenda',
    titulo: 'Agenda',
    subtitulo: 'Atendimentos e horários',
    icone: 'calendar-outline',
    rota: '/(admin)/agenda',
  },
  {
    id: 'clientes',
    titulo: 'Clientes',
    subtitulo: 'Base e contatos',
    icone: 'people-outline',
    rota: '/(admin)/clientes',
  },
  {
    id: 'catalogo-equipe',
    titulo: 'Catálogo e Equipe',
    subtitulo: 'Serviços e profissionais',
    icone: 'layers-outline',
    rota: '/(admin)/catalogo-equipe',
  },
  {
    id: 'servicos',
    titulo: 'Serviços',
    subtitulo: 'Preços e duração',
    icone: 'color-palette-outline',
    rota: '/(admin)/catalogo-equipe',
  },
  {
    id: 'pacotes',
    titulo: 'Pacotes',
    subtitulo: 'Combos especiais',
    icone: 'gift-outline',
    rota: '/(admin)/pacotes',
  },
  {
    id: 'caixa',
    titulo: 'Caixa',
    subtitulo: 'Entradas, saídas e comissões',
    icone: 'cash-outline',
    rota: '/(admin)/caixa',
  },
  {
    id: 'despesas',
    titulo: 'Despesas',
    subtitulo: 'Custos e saídas',
    icone: 'receipt-outline',
    rota: '/(admin)/despesas',
  },
  {
    id: 'relatorios',
    titulo: 'Relatórios',
    subtitulo: 'Desempenho financeiro',
    icone: 'bar-chart-outline',
    rota: '/(admin)/relatorios',
  },
  {
    id: 'notificacoes',
    titulo: 'Notificações',
    subtitulo: 'Avisos para clientes e equipe',
    icone: 'notifications-outline',
    rota: '/(admin)/notificacoes',
  },
];

function formatarMoeda(valor) {
  return (Number(valor) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export default function AdminDashboardScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { tema } = useAcessibilidade();

  const bgPrimary = tema?.bgPrimary || '#272A27';
  const bgSurface = tema?.bgSurface || '#323532';
  const bgElevated = tema?.bgElevated || '#252825';
  const accent = tema?.accent || '#FF98B9';
  const textPrimary = tema?.textPrimary || '#FFFFFF';
  const textSecondary = tema?.textSecondary || '#B5B5B5';
  const borderSubtle = tema?.borderSubtle || 'rgba(255, 255, 255, 0.08)';

  const [agendamentos, setAgendamentos] = useState([]);
  const [servicos, setServicos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [despesas, setDespesas] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let unsubAgendamentos = null;
    let unsubServicos = null;
    let unsubUsuarios = null;
    let unsubDespesas = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubAgendamentos) { unsubAgendamentos(); unsubAgendamentos = null; }
      if (unsubServicos) { unsubServicos(); unsubServicos = null; }
      if (unsubUsuarios) { unsubUsuarios(); unsubUsuarios = null; }
      if (unsubDespesas) { unsubDespesas(); unsubDespesas = null; }

      if (!user) {
        setCarregando(false);
        return;
      }

      unsubAgendamentos = onSnapshot(
        query(collection(db, 'agendamentos')),
        (snap) => {
          setAgendamentos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          setCarregando(false);
        },
        () => setCarregando(false)
      );

      unsubServicos = onSnapshot(
        query(collection(db, 'servicos')),
        (snap) => {
          setServicos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        () => {}
      );

      unsubUsuarios = onSnapshot(
        query(collection(db, 'usuarios')),
        (snap) => {
          setUsuarios(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        () => {}
      );

      unsubDespesas = onSnapshot(
        query(collection(db, 'despesas')),
        (snap) => {
          setDespesas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        () => {}
      );
    });

    return () => {
      unsubAuth();
      if (unsubAgendamentos) unsubAgendamentos();
      if (unsubServicos) unsubServicos();
      if (unsubUsuarios) unsubUsuarios();
      if (unsubDespesas) unsubDespesas();
    };
  }, []);

  const metricas = useMemo(() => {
    let entrouNoCaixa = 0;
    let comissoesAPagar = 0;
    let concluidos = 0;

    for (const item of agendamentos) {
      const status = normalizarTexto(item.status || '');
      const valor = Number(item.valor ?? item.preco ?? 0) || 0;
      const taxa = Number(item.taxaComissao ?? 50) || 50;
      const comissao =
        item.valorComissao !== undefined
          ? Number(item.valorComissao) || 0
          : (valor * taxa) / 100;

      if (status === 'concluido' || status === 'finalizado') {
        concluidos += 1;
        entrouNoCaixa += valor;
        if (!item.comissaoPaga) {
          comissoesAPagar += comissao;
        }
      }
    }

    const totalDespesas = despesas.reduce(
      (acc, d) => acc + (Number(d.valor) || 0),
      0
    );

    const balancoLiquido = entrouNoCaixa - comissoesAPagar - totalDespesas;

    const totalEquipe = usuarios.filter((u) => {
      const nivel = normalizarTexto(u.nivelAcesso || u.cargo || u.role || '');
      return (
        (nivel === 'profissional' || nivel === 'funcionario') &&
        u.ativo !== false
      );
    }).length;

    const totalServicos = servicos.filter((s) => s.ativo !== false).length;

    return {
      entrouNoCaixa,
      comissoesAPagar,
      totalDespesas,
      balancoLiquido,
      concluidos,
      totalAgendamentos: agendamentos.length,
      totalServicos,
      totalEquipe,
    };
  }, [agendamentos, servicos, usuarios, despesas]);

  function abrirMenuLateral() {
    if (navigation && typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    }
  }

  function navegarPara(rota) {
    if (!rota || typeof rota !== 'string') return;
    router.push(rota);
  }

  const positivo = metricas.balancoLiquido >= 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgPrimary }]} edges={['top', 'bottom']}>
      <View style={styles.topHeader}>
        <TouchableOpacity
          onPress={abrirMenuLateral}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Abrir menu"
          style={styles.menuBtn}
        >
          <Ionicons name="menu" size={26} color={accent} />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: textPrimary }]}>
            Lirium Esmalteria
          </Text>
          <Text style={[styles.headerSub, { color: textSecondary }]}>
            Painel administrativo
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.financeCard,
            { backgroundColor: bgSurface, borderColor: accent },
          ]}
        >
          <View style={styles.financeTopRow}>
            <View style={styles.financeLabelGroup}>
              <View style={[styles.trendBadge, { backgroundColor: bgElevated }]}>
                <Ionicons name="trending-up" size={16} color={accent} />
              </View>
              <Text style={[styles.financeLabel, { color: textPrimary }]}>
                Balanço Líquido (após comissões)
              </Text>
            </View>

            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: positivo
                    ? 'rgba(102, 187, 106, 0.16)'
                    : 'rgba(239, 83, 80, 0.16)',
                },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: positivo ? '#66BB6A' : '#EF5350' },
                ]}
              >
                {positivo ? 'Positivo' : 'Negativo'}
              </Text>
            </View>
          </View>

          {carregando ? (
            <ActivityIndicator size="small" color={accent} style={{ marginVertical: 14 }} />
          ) : (
            <Text style={[styles.balancoValor, { color: accent }]}>
              {formatarMoeda(metricas.balancoLiquido)}
            </Text>
          )}

          <View style={styles.financeMiniRow}>
            <View style={[styles.miniBox, { backgroundColor: bgElevated }]}>
              <View style={styles.miniBoxHeader}>
                <Ionicons name="arrow-down-circle-outline" size={15} color="#66BB6A" />
                <Text style={[styles.miniBoxTitle, { color: textSecondary }]}>
                  Entrou no Caixa
                </Text>
              </View>
              <Text style={[styles.miniBoxValue, { color: '#66BB6A' }]}>
                {formatarMoeda(metricas.entrouNoCaixa)}
              </Text>
              <Text style={[styles.miniBoxSub, { color: textSecondary }]}>
                {metricas.concluidos} concluído(s)
              </Text>
            </View>

            <View style={[styles.miniBox, { backgroundColor: bgElevated }]}>
              <View style={styles.miniBoxHeader}>
                <Ionicons name="person-outline" size={15} color="#FFA726" />
                <Text style={[styles.miniBoxTitle, { color: textSecondary }]}>
                  Comissões a Pagar
                </Text>
              </View>
              <Text style={[styles.miniBoxValue, { color: '#FFA726' }]}>
                {formatarMoeda(metricas.comissoesAPagar)}
              </Text>
              <Text style={[styles.miniBoxSub, { color: textSecondary }]}>
                Saídas/Desp.: {formatarMoeda(metricas.totalDespesas)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <TouchableOpacity
            style={[
              styles.kpiCard,
              { backgroundColor: bgSurface, borderColor: borderSubtle },
            ]}
            onPress={() => navegarPara('/(admin)/agenda')}
            activeOpacity={0.85}
          >
            <Text style={[styles.kpiNumber, { color: textPrimary }]}>
              {metricas.totalAgendamentos}
            </Text>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>
              Agendamentos
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.kpiCard,
              { backgroundColor: bgSurface, borderColor: borderSubtle },
            ]}
            onPress={() => navegarPara('/(admin)/catalogo-equipe')}
            activeOpacity={0.85}
          >
            <Text style={[styles.kpiNumber, { color: textPrimary }]}>
              {metricas.totalServicos}
            </Text>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>
              Serviços
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.kpiCard,
              { backgroundColor: bgSurface, borderColor: borderSubtle },
            ]}
            onPress={() => navegarPara('/(admin)/catalogo-equipe')}
            activeOpacity={0.85}
          >
            <Text style={[styles.kpiNumber, { color: textPrimary }]}>
              {metricas.totalEquipe}
            </Text>
            <Text style={[styles.kpiLabel, { color: textSecondary }]}>
              Equipe
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: textPrimary }]}>
            Módulos do Sistema
          </Text>
          <Text style={[styles.sectionCount, { color: textSecondary }]}>
            {MODULOS_SISTEMA.length} áreas
          </Text>
        </View>

        <View style={styles.modulosGrid}>
          {MODULOS_SISTEMA.map((modulo) => (
            <TouchableOpacity
              key={modulo.id}
              style={[
                styles.moduloCard,
                { backgroundColor: bgSurface, borderColor: borderSubtle },
              ]}
              onPress={() => navegarPara(modulo.rota)}
              activeOpacity={0.85}
            >
              <View style={styles.moduloTopRow}>
                <View style={[styles.moduloIconBox, { backgroundColor: bgElevated }]}>
                  <Ionicons name={modulo.icone} size={20} color={accent} />
                </View>
                <Ionicons name="open-outline" size={16} color={textSecondary} />
              </View>

              <Text style={[styles.moduloTitle, { color: textPrimary }]}>
                {modulo.titulo}
              </Text>
              <Text style={[styles.moduloSub, { color: textSecondary }]}>
                {modulo.subtitulo}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <BotaoAcessibilidade />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
  },
  menuBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  financeCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  financeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  financeLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  trendBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  financeLabel: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  balancoValor: {
    fontSize: 30,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 14,
  },
  financeMiniRow: {
    flexDirection: 'row',
    gap: 10,
  },
  miniBox: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
  },
  miniBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  miniBoxTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  miniBoxValue: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  miniBoxSub: {
    fontSize: 11,
    marginTop: 3,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  kpiNumber: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  kpiLabel: {
    fontSize: 12,
    marginTop: 4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  sectionCount: {
    fontSize: 12,
  },
  modulosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  moduloCard: {
    width: '48%',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
  },
  moduloTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  moduloIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduloTitle: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  moduloSub: {
    fontSize: 12,
    marginTop: 3,
  },
});