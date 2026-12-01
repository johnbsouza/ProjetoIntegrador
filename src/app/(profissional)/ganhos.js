import { Ionicons } from '@expo/vector-icons';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const COMISSAO_PADRAO_PERCENTUAL = 50;

const PERIODOS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mês' },
];

function formatarMoeda(valor) {
  const numero = Number(valor) || 0;
  return `R$ ${numero.toFixed(2).replace('.', ',')}`;
}

function normalizarStatus(status) {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'concluido' || s === 'concluído') return 'concluido';
  if (s === 'cancelado') return 'cancelado';
  return 'confirmado';
}

function extrairPercentualComissao(dadosUsuario) {
  if (!dadosUsuario) return COMISSAO_PADRAO_PERCENTUAL;
  const bruto =
    dadosUsuario.comissaoPorcentagem ??
    dadosUsuario.percentualComissao ??
    dadosUsuario.comissao ??
    dadosUsuario.porcentagemComissao ??
    COMISSAO_PADRAO_PERCENTUAL;

  const limpo =
    typeof bruto === 'string'
      ? Number(bruto.replace('%', '').replace(',', '.').trim())
      : Number(bruto);

  if (!Number.isFinite(limpo) || limpo < 0) {
    return COMISSAO_PADRAO_PERCENTUAL;
  }
  return Math.min(limpo, 100);
}

function extrairDataIso(item) {
  const raw = item.data || item.dataAgendamento || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
    const [dd, mm, yyyy] = raw.split('/');
    return `${yyyy}-${mm}-${dd}`;
  }
  return '';
}

function dentroDoPeriodo(dataIso, periodoId) {
  if (!dataIso) return true;
  const [y, m, d] = dataIso.split('-').map(Number);
  const dataRef = new Date(y, m - 1, d);
  const agora = new Date();
  const hojeZero = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());

  if (periodoId === 'hoje') {
    return dataRef.getTime() === hojeZero.getTime();
  }

  if (periodoId === 'semana') {
    const diaSemana = hojeZero.getDay();
    const inicioSemana = new Date(hojeZero);
    inicioSemana.setDate(hojeZero.getDate() - diaSemana);
    const fimSemana = new Date(inicioSemana);
    fimSemana.setDate(inicioSemana.getDate() + 6);
    return dataRef >= inicioSemana && dataRef <= fimSemana;
  }

  return (
    dataRef.getFullYear() === hojeZero.getFullYear() &&
    dataRef.getMonth() === hojeZero.getMonth()
  );
}

export default function GanhosComissoesScreen() {
  const { tema, config } = useAcessibilidade();
  const usuarioAtual = auth.currentUser;

  const [periodo, setPeriodo] = useState('mes');
  const [nomeProfissional, setNomeProfissional] = useState(
    usuarioAtual?.displayName || 'Profissional'
  );
  const [percentualComissao, setPercentualComissao] = useState(
    COMISSAO_PADRAO_PERCENTUAL
  );
  const [agendamentosProfissional, setAgendamentosProfissional] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);

  useEffect(() => {
    if (!usuarioAtual?.uid) {
      setCarregando(false);
      return;
    }

    const userRef = doc(db, 'usuarios', usuarioAtual.uid);
    const unsubUser = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const dados = snap.data();
          if (dados.nome) setNomeProfissional(dados.nome);
          setPercentualComissao(extrairPercentualComissao(dados));
        }
      },
      (error) => {
        console.error('Erro ao carregar dados da profissional:', error);
      }
    );

    return () => unsubUser();
  }, [usuarioAtual?.uid]);

  useEffect(() => {
    if (!usuarioAtual?.uid) {
      setAgendamentosProfissional([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);
    const docsMap = new Map();

    function atualizarLista() {
      const filtrados = Array.from(docsMap.values()).filter((item) => {
        const profId = item.idProfissional || item.profissionalId || '';
        return profId === usuarioAtual.uid && normalizarStatus(item.status) !== 'cancelado';
      });

      filtrados.sort((a, b) => {
        const chaveA = `${extrairDataIso(a)} ${a.horario || ''}`;
        const chaveB = `${extrairDataIso(b)} ${b.horario || ''}`;
        return chaveB.localeCompare(chaveA);
      });

      setAgendamentosProfissional(filtrados);
      setCarregando(false);
      setAtualizando(false);
    }

    const qPrincipal = query(
      collection(db, 'agendamentos'),
      where('idProfissional', '==', usuarioAtual.uid)
    );

    const qLegado = query(
      collection(db, 'agendamentos'),
      where('profissionalId', '==', usuarioAtual.uid)
    );

    const unsubPrincipal = onSnapshot(
      qPrincipal,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            docsMap.delete(change.doc.id);
          } else {
            docsMap.set(change.doc.id, { id: change.doc.id, ...change.doc.data() });
          }
        });
        atualizarLista();
      },
      (error) => {
        console.error('Erro ao buscar agendamentos para comissões:', error);
        Alert.alert('Erro', 'Não foi possível calcular os ganhos.');
        setCarregando(false);
        setAtualizando(false);
      }
    );

    const unsubLegado = onSnapshot(
      qLegado,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            if (!snapshot.docs.some((d) => d.id === change.doc.id)) {
              docsMap.delete(change.doc.id);
            }
          } else if (!docsMap.has(change.doc.id)) {
            docsMap.set(change.doc.id, { id: change.doc.id, ...change.doc.data() });
          }
        });
        atualizarLista();
      },
      () => {}
    );

    return () => {
      unsubPrincipal();
      unsubLegado();
    };
  }, [usuarioAtual?.uid]);

  const itensPeriodo = useMemo(() => {
    return agendamentosProfissional.filter((item) =>
      dentroDoPeriodo(extrairDataIso(item), periodo)
    );
  }, [agendamentosProfissional, periodo]);

  const resumoFinanceiro = useMemo(() => {
    const concluidos = itensPeriodo.filter(
      (item) => normalizarStatus(item.status) === 'concluido'
    );
    const confirmados = itensPeriodo.filter(
      (item) => normalizarStatus(item.status) === 'confirmado'
    );

    const totalBrutoConcluido = concluidos.reduce(
      (soma, item) => soma + (Number(item.preco) || 0),
      0
    );
    const totalBrutoPrevisto = confirmados.reduce(
      (soma, item) => soma + (Number(item.preco) || 0),
      0
    );

    const comissaoLiberada = totalBrutoConcluido * (percentualComissao / 100);
    const comissaoPrevista = totalBrutoPrevisto * (percentualComissao / 100);
    const parteSalao = totalBrutoConcluido - comissaoLiberada;
    const ticketMedio =
      concluidos.length > 0 ? totalBrutoConcluido / concluidos.length : 0;

    return {
      quantidadeConcluidos: concluidos.length,
      quantidadeConfirmados: confirmados.length,
      totalBrutoConcluido,
      comissaoLiberada,
      comissaoPrevista,
      parteSalao,
      ticketMedio,
    };
  }, [itensPeriodo, percentualComissao]);

  function handleRefresh() {
    setAtualizando(true);
    setTimeout(() => setAtualizando(false), 500);
  }

  function renderItem({ item }) {
    const statusNorm = normalizarStatus(item.status);
    const ehConcluido = statusNorm === 'concluido';
    const precoItem = Number(item.preco) || 0;
    const comissaoItem = precoItem * (percentualComissao / 100);
    const nomeCliente = item.nomeCliente || item.clienteNome || 'Cliente';
    const nomeServico = item.nomeServico || item.servicoNome || 'Serviço';
    const dataExibicao = item.dataFormatada || item.data || item.dataAgendamento || '';

    return (
      <View
        accessible
        accessibilityLabel={`${nomeServico}, ${ehConcluido ? 'concluído' : 'confirmado'}, valor ${formatarMoeda(precoItem)}, cliente ${nomeCliente}. Comissão de ${percentualComissao}%: ${formatarMoeda(comissaoItem)}`}
        style={[
          styles.cardItem,
          {
            backgroundColor: tema.bgSurface,
            borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
          },
        ]}
      >
        <View style={styles.cardTopo}>
          <Text
            style={[
              styles.servicoNome,
              { color: tema.textPrimary, fontSize: tema.fontSize(15) },
            ]}
          >
            {nomeServico}
          </Text>
          <View
            style={[
              styles.statusTag,
              {
                backgroundColor: ehConcluido ? tema.successSoft : tema.infoSoft,
                borderColor: ehConcluido ? tema.success : tema.info,
              },
            ]}
          >
            <Text
              style={[
                styles.statusTagTexto,
                {
                  color: ehConcluido ? tema.success : tema.info,
                  fontSize: tema.fontSize(11),
                },
              ]}
            >
              {ehConcluido ? 'Liberada' : 'Prevista'}
            </Text>
          </View>
        </View>

        <Text
          style={[
            styles.detalheTexto,
            { color: tema.textMuted, fontSize: tema.fontSize(12) },
          ]}
        >
          Cliente: {nomeCliente}
          {dataExibicao ? ` • ${dataExibicao}` : ''}
          {item.horario ? ` às ${item.horario}` : ''} • Bruto: {formatarMoeda(precoItem)}
        </Text>

        <View style={[styles.cardRodape, { borderTopColor: tema.borderSubtle }]}>
          <Text
            style={[
              styles.comissaoLabel,
              { color: tema.textSecondary, fontSize: tema.fontSize(12) },
            ]}
          >
            Comissão ({percentualComissao}%):
          </Text>
          <Text
            style={[
              styles.comissaoValor,
              {
                color: ehConcluido ? tema.success : tema.info,
                fontSize: tema.fontSize(14),
              },
            ]}
          >
            {formatarMoeda(comissaoItem)}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      <View
        style={[
          styles.filtroBarra,
          {
            backgroundColor: tema.bgSurface,
            borderBottomColor: tema.borderSubtle,
          },
        ]}
      >
        {PERIODOS.map((item) => {
          const ativo = periodo === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              accessibilityLabel={`Filtrar por ${item.label}`}
              accessibilityState={{ selected: ativo }}
              style={[
                styles.filtroPill,
                {
                  minHeight: tema.minTouchHeight,
                  backgroundColor: ativo ? tema.accent : tema.bgElevated,
                  borderColor: ativo
                    ? tema.accent
                    : config.altoContraste
                      ? tema.accentBorder
                      : tema.borderSubtle,
                },
              ]}
              onPress={() => setPeriodo(item.id)}
            >
              <Text
                style={[
                  styles.filtroTexto,
                  {
                    color: ativo ? tema.textOnAccent : tema.textSecondary,
                    fontSize: tema.fontSize(13),
                  },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {carregando ? (
        <View style={styles.centro}>
          <ActivityIndicator size="large" color={tema.accent} />
          <Text
            style={[
              styles.estadoTexto,
              { color: tema.textSecondary, fontSize: tema.fontSize(14) },
            ]}
          >
            A calcular as suas comissões...
          </Text>
        </View>
      ) : !usuarioAtual ? (
        <View style={styles.centro}>
          <Ionicons name="lock-closed-outline" size={44} color={tema.textMuted} accessible={false} />
          <Text
            style={[
              styles.estadoTitulo,
              { color: tema.textPrimary, fontSize: tema.fontSize(17) },
            ]}
          >
            Sessão não encontrada
          </Text>
          <Text
            style={[
              styles.estadoTexto,
              { color: tema.textSecondary, fontSize: tema.fontSize(14) },
            ]}
          >
            Inicie sessão na conta profissional para visualizar os seus ganhos.
          </Text>
        </View>
      ) : (
        <FlatList
          data={itensPeriodo}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listaContent,
            {
              paddingBottom: 96 + tema.espacoExtra,
              gap: 12 + tema.espacoExtra,
            },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={atualizando}
              onRefresh={handleRefresh}
              tintColor={tema.accent}
              colors={[tema.accent]}
            />
          }
          ListHeaderComponent={
            <View style={styles.headerBloco}>
              <View
                style={[
                  styles.destaqueCard,
                  {
                    backgroundColor: tema.bgSurface,
                    borderColor: tema.accentBorder,
                    marginBottom: 12 + tema.espacoExtra,
                  },
                ]}
              >
                <View style={styles.destaqueTopo}>
                  <Text
                    style={[
                      styles.destaqueLabel,
                      { color: tema.textSecondary, fontSize: tema.fontSize(13) },
                    ]}
                  >
                    Comissão Liberada
                  </Text>
                  <View
                    style={[
                      styles.badgePercentual,
                      {
                        backgroundColor: tema.accentSoft,
                        borderColor: tema.accentBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgePercentualTexto,
                        { color: tema.accent, fontSize: tema.fontSize(11) },
                      ]}
                    >
                      {percentualComissao}%
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.valorDestaque,
                    { color: tema.accent, fontSize: tema.fontSize(30) },
                  ]}
                >
                  {formatarMoeda(resumoFinanceiro.comissaoLiberada)}
                </Text>

                <Text
                  style={[
                    styles.profissionalSub,
                    { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                  ]}
                >
                  {nomeProfissional} • {resumoFinanceiro.quantidadeConcluidos}{' '}
                  {resumoFinanceiro.quantidadeConcluidos === 1
                    ? 'concluído'
                    : 'concluídos'}{' '}
                  • Prevista: {formatarMoeda(resumoFinanceiro.comissaoPrevista)} (
                  {resumoFinanceiro.quantidadeConfirmados})
                </Text>
              </View>

              <View
                style={[
                  styles.metricasRow,
                  { gap: 10 + tema.espacoExtra, marginBottom: 18 + tema.espacoExtra },
                ]}
              >
                <View
                  style={[
                    styles.metricaCard,
                    {
                      backgroundColor: tema.bgElevated,
                      borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.metricaLabel,
                      { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                    ]}
                  >
                    Ticket Médio
                  </Text>
                  <Text
                    style={[
                      styles.metricaValor,
                      { color: tema.textPrimary, fontSize: tema.fontSize(16) },
                    ]}
                  >
                    {formatarMoeda(resumoFinanceiro.ticketMedio)}
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricaCard,
                    {
                      backgroundColor: tema.bgElevated,
                      borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.metricaLabel,
                      { color: tema.textSecondary, fontSize: tema.fontSize(12) },
                    ]}
                  >
                    Repasse Salão
                  </Text>
                  <Text
                    style={[
                      styles.metricaValorSecundario,
                      { color: tema.info, fontSize: tema.fontSize(16) },
                    ]}
                  >
                    {formatarMoeda(resumoFinanceiro.parteSalao)}
                  </Text>
                </View>
              </View>

              <Text
                accessibilityRole="header"
                style={[
                  styles.secaoTitulo,
                  { color: tema.accent, fontSize: tema.fontSize(15) },
                ]}
              >
                Extrato do Período
              </Text>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.centro}>
              <Ionicons name="wallet-outline" size={48} color={tema.textMuted} accessible={false} />
              <Text
                style={[
                  styles.estadoTitulo,
                  { color: tema.textPrimary, fontSize: tema.fontSize(17) },
                ]}
              >
                Nenhum registro no período
              </Text>
              <Text
                style={[
                  styles.estadoTexto,
                  { color: tema.textSecondary, fontSize: tema.fontSize(14) },
                ]}
              >
                Os atendimentos confirmados e concluídos neste filtro aparecerão aqui.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filtroBarra: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  filtroPill: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  filtroTexto: {
    fontWeight: 'bold',
  },
  listaContent: {
    padding: 16,
    flexGrow: 1,
  },
  headerBloco: {
    marginBottom: 4,
  },
  destaqueCard: {
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
  },
  destaqueTopo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  destaqueLabel: {
    fontWeight: '600',
  },
  badgePercentual: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgePercentualTexto: {
    fontWeight: 'bold',
  },
  valorDestaque: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  profissionalSub: {},
  metricasRow: {
    flexDirection: 'row',
  },
  metricaCard: {
    flex: 1,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
  },
  metricaLabel: {
    marginBottom: 4,
  },
  metricaValor: {
    fontWeight: 'bold',
  },
  metricaValorSecundario: {
    fontWeight: 'bold',
  },
  secaoTitulo: {
    fontWeight: 'bold',
  },
  cardItem: {
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
  },
  cardTopo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  servicoNome: {
    fontWeight: 'bold',
    flex: 1,
  },
  statusTag: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusTagTexto: {
    fontWeight: 'bold',
  },
  detalheTexto: {
    marginBottom: 10,
  },
  cardRodape: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  comissaoLabel: {
    fontWeight: '600',
  },
  comissaoValor: {
    fontWeight: 'bold',
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 24,
    gap: 10,
  },
  estadoTitulo: {
    fontWeight: 'bold',
    textAlign: 'center',
  },
  estadoTexto: {
    textAlign: 'center',
    lineHeight: 20,
  },
});