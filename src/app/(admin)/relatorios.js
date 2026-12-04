import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BotaoAcessibilidade from '../../components/BotaoAcessibilidade';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import {
  agendamentoEstaConcluido,
  agendamentoOcupaHorario,
  extrairPercentualComissao,
  extrairValorServico,
  formatarMesChave,
  normalizarTexto,
  obterDataChaveAgendamento,
  obterHoraAgendamento,
  parseDataChave,
  parseNumeroMonetario,
  pertenceAoProfissional,
} from '../../utils/agendaLirium';

export default function AdminRelatoriosScreen() {
  const navigation = useNavigation();
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [agendamentos, setAgendamentos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [movimentosCaixa, setMovimentosCaixa] = useState([]);
  const [despesas, setDespesas] = useState([]);
  const [carregando, setCarregando] = useState(true);

  const [periodoFiltro, setPeriodoFiltro] = useState('todos');
  const [funcionarioFiltroId, setFuncionarioFiltroId] = useState('todos');
  const [modalFuncionarioAberto, setModalFuncionarioAberto] = useState(false);

  useEffect(() => {
    const unsubAgendamentos = onSnapshot(
      query(collection(db, 'agendamentos')),
      (snap) => {
        setAgendamentos(
          snap.docs.map((d) => {
            const dados = { id: d.id, ...d.data() };
            return {
              ...dados,
              dataChave: obterDataChaveAgendamento(dados),
              horaFormatada: obterHoraAgendamento(dados),
            };
          })
        );
        setCarregando(false);
      },
      () => setCarregando(false)
    );

    const unsubUsuarios = onSnapshot(query(collection(db, 'usuarios')), (snap) => {
      setUsuarios(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    const unsubCaixa = onSnapshot(query(collection(db, 'caixa')), (snap) => {
      setMovimentosCaixa(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    const unsubDespesas = onSnapshot(query(collection(db, 'despesas')), (snap) => {
      setDespesas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubAgendamentos();
      unsubUsuarios();
      unsubCaixa();
      unsubDespesas();
    };
  }, []);

  const mesAtualChave = useMemo(() => formatarMesChave(new Date()), []);

  const profissionais = useMemo(() => {
    return usuarios.filter((u) => {
      const nivel = normalizarTexto(u.nivelAcesso || u.cargo || u.role);
      return nivel === 'profissional' || nivel === 'funcionario';
    });
  }, [usuarios]);

  const agendamentosPeriodo = useMemo(() => {
    if (periodoFiltro === 'mes') {
      return agendamentos.filter((a) =>
        String(a.dataChave || '').startsWith(mesAtualChave)
      );
    }
    return agendamentos;
  }, [agendamentos, periodoFiltro, mesAtualChave]);

  const caixaPeriodo = useMemo(() => {
    if (periodoFiltro === 'mes') {
      return movimentosCaixa.filter((m) =>
        String(m.data || '').startsWith(mesAtualChave)
      );
    }
    return movimentosCaixa;
  }, [movimentosCaixa, periodoFiltro, mesAtualChave]);

  const despesasPeriodo = useMemo(() => {
    if (periodoFiltro === 'mes') {
      return despesas.filter((d) => String(d.data || '').startsWith(mesAtualChave));
    }
    return despesas;
  }, [despesas, periodoFiltro, mesAtualChave]);

  const relatorioEquipe = useMemo(() => {
    return profissionais
      .map((prof) => {
        const referencia = {
          ids: [prof.id, prof.uid, prof.userId].filter(Boolean),
          uid: prof.uid || prof.id,
          docId: prof.id,
          email: prof.email || null,
          nome: prof.nome || null,
        };

        const percentual = extrairPercentualComissao(prof, 50);

        let brutoConcluido = 0;
        let comissaoAtualPagar = 0;
        let comissaoFutura = 0;
        let comissaoJaPaga = 0;
        let qtdConcluidos = 0;
        let qtdAgendados = 0;

        agendamentosPeriodo.forEach((item) => {
          if (!agendamentoOcupaHorario(item)) return;
          if (!pertenceAoProfissional(item, referencia)) return;

          const valorServico = extrairValorServico(item);
          const percItem =
            item.comissaoPercentual !== undefined && item.comissaoPercentual !== null
              ? Number(item.comissaoPercentual)
              : percentual;

          const valorComissao =
            agendamentoEstaConcluido(item) && Number(item.valorComissao) > 0
              ? Number(item.valorComissao)
              : Number(((valorServico * percItem) / 100).toFixed(2));

          if (agendamentoEstaConcluido(item)) {
            brutoConcluido += valorServico;
            qtdConcluidos += 1;
            if (item.comissaoPaga) {
              comissaoJaPaga += valorComissao;
            } else {
              comissaoAtualPagar += valorComissao;
            }
          } else {
            comissaoFutura += valorComissao;
            qtdAgendados += 1;
          }
        });

        const pagamentosHistorico = caixaPeriodo.filter((mov) => {
          if (mov.origem !== 'pagamento_comissao') return false;
          if (mov.profissionalId && referencia.ids.includes(String(mov.profissionalId))) {
            return true;
          }
          return (
            normalizarTexto(mov.profissionalNome) &&
            normalizarTexto(mov.profissionalNome) === normalizarTexto(prof.nome)
          );
        });

        return {
          id: prof.id,
          nome: prof.nome || prof.email || 'Profissional',
          percentual,
          brutoConcluido,
          comissaoAtualPagar,
          comissaoFutura,
          comissaoJaPaga,
          qtdConcluidos,
          qtdAgendados,
          pagamentosHistorico,
        };
      })
      .sort((a, b) => b.brutoConcluido - a.brutoConcluido);
  }, [profissionais, agendamentosPeriodo, caixaPeriodo]);

  const indicadoresGerais = useMemo(() => {
    const concluidos = agendamentosPeriodo.filter(agendamentoEstaConcluido);
    const pendentes = agendamentosPeriodo.filter(
      (a) => agendamentoOcupaHorario(a) && !agendamentoEstaConcluido(a)
    );
    const cancelados = agendamentosPeriodo.filter((a) => !agendamentoOcupaHorario(a));

    const faturamentoServicos = concluidos.reduce(
      (acc, item) => acc + extrairValorServico(item),
      0
    );

    let entradasManuais = 0;
    let saidasCaixa = 0;

    caixaPeriodo.forEach((mov) => {
      const tipo = normalizarTexto(mov.tipo);
      const valor = parseNumeroMonetario(mov.valor);
      if (tipo === 'saida' || tipo === 'despesa') {
        saidasCaixa += valor;
      } else if (mov.origem !== 'agendamento' && !String(mov.id).startsWith('agendamento_')) {
        entradasManuais += valor;
      }
    });

    const totalDespesas = despesasPeriodo.reduce(
      (acc, d) => acc + parseNumeroMonetario(d.valor),
      0
    );

    const totalEntradasCaixa = faturamentoServicos + entradasManuais;
    const totalSaidasOperacionais = saidasCaixa + totalDespesas;

    const totalComissaoAtualPagar = relatorioEquipe.reduce(
      (acc, f) => acc + f.comissaoAtualPagar,
      0
    );
    const totalComissaoFutura = relatorioEquipe.reduce(
      (acc, f) => acc + f.comissaoFutura,
      0
    );
    const totalComissaoJaPaga = relatorioEquipe.reduce(
      (acc, f) => acc + f.comissaoJaPaga,
      0
    );

    const lucroLiquidoFinal =
      totalEntradasCaixa - totalSaidasOperacionais - totalComissaoAtualPagar;

    const ticketMedio =
      concluidos.length > 0 ? faturamentoServicos / concluidos.length : 0;

    const mapaServicos = new Map();
    concluidos.forEach((item) => {
      const nome = item.servicoNome || 'Serviço de Esmalteria';
      const atual = mapaServicos.get(nome) || { nome, qtd: 0, total: 0 };
      atual.qtd += 1;
      atual.total += extrairValorServico(item);
      mapaServicos.set(nome, atual);
    });

    const rankingServicos = Array.from(mapaServicos.values()).sort(
      (a, b) => b.total - a.total
    );

    return {
      qtdConcluidos: concluidos.length,
      qtdPendentes: pendentes.length,
      qtdCancelados: cancelados.length,
      faturamentoServicos,
      totalEntradasCaixa,
      totalSaidasOperacionais,
      totalComissaoAtualPagar,
      totalComissaoFutura,
      totalComissaoJaPaga,
      lucroLiquidoFinal,
      ticketMedio,
      rankingServicos,
    };
  }, [agendamentosPeriodo, caixaPeriodo, despesasPeriodo, relatorioEquipe]);

  const equipeFiltrada = useMemo(() => {
    if (funcionarioFiltroId === 'todos') return relatorioEquipe;
    return relatorioEquipe.filter((f) => f.id === funcionarioFiltroId);
  }, [relatorioEquipe, funcionarioFiltroId]);

  const pagamentosComissaoFiltrados = useMemo(() => {
    return equipeFiltrada.flatMap((f) =>
      f.pagamentosHistorico.map((p) => ({
        ...p,
        nomeProfissional: f.nome,
      }))
    );
  }, [equipeFiltrada]);

  function formatarMoeda(valor) {
    const num = Number(valor) || 0;
    const sinal = num < 0 ? '- ' : '';
    return `${sinal}R$ ${Math.abs(num).toFixed(2).replace('.', ',')}`;
  }

  function formatarDataBR(dataChave) {
    const dt = parseDataChave(dataChave);
    if (!dt) return dataChave || '--/--/----';
    return dt.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['top', 'bottom']}>
      <View style={styles.appBar}>
        <TouchableOpacity
          style={styles.menuBtn}
          onPress={() => navigation.openDrawer()}
          activeOpacity={0.8}
        >
          <Ionicons name="menu" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={[styles.appBarTitle, { color: accent }]}>Relatórios Gerenciais</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.segmentBar, { backgroundColor: cardBg }]}>
          {[
            { key: 'mes', label: 'Mês Atual' },
            { key: 'todos', label: 'Todo o Período' },
          ].map((aba) => {
            const ativa = periodoFiltro === aba.key;
            return (
              <TouchableOpacity
                key={aba.key}
                style={[styles.segmentBtn, ativa && { backgroundColor: accent }]}
                onPress={() => setPeriodoFiltro(aba.key)}
              >
                <Text style={[styles.segmentText, ativa && styles.segmentTextActive]}>
                  {aba.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 30 }} />
        ) : (
          <>
            <View style={[styles.heroCard, { backgroundColor: cardBg, borderColor: accent }]}>
              <Text style={styles.heroLabel}>Resultado Líquido do Período</Text>
              <Text style={[styles.heroValue, { color: accent }]}>
                {formatarMoeda(indicadoresGerais.lucroLiquidoFinal)}
              </Text>
              <Text style={styles.heroSub}>
                Ticket Médio: {formatarMoeda(indicadoresGerais.ticketMedio)} •{' '}
                {indicadoresGerais.qtdConcluidos} concluído(s)
              </Text>

              <View style={styles.kpiGrid}>
                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>Entrou no Caixa</Text>
                  <Text style={[styles.kpiValue, { color: '#81C784' }]}>
                    {formatarMoeda(indicadoresGerais.totalEntradasCaixa)}
                  </Text>
                </View>

                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>Saídas / Desp.</Text>
                  <Text style={[styles.kpiValue, { color: '#FF8A80' }]}>
                    {formatarMoeda(indicadoresGerais.totalSaidasOperacionais)}
                  </Text>
                </View>

                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>Comissões a Pagar</Text>
                  <Text style={[styles.kpiValue, { color: '#FFB74D' }]}>
                    {formatarMoeda(indicadoresGerais.totalComissaoAtualPagar)}
                  </Text>
                </View>

                <View style={styles.kpiBox}>
                  <Text style={styles.kpiLabel}>Comissões Futuras</Text>
                  <Text style={[styles.kpiValue, { color: '#64B5F6' }]}>
                    {formatarMoeda(indicadoresGerais.totalComissaoFutura)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.statusRow}>
              <View style={[styles.statusMini, { backgroundColor: cardBg }]}>
                <Text style={[styles.statusNum, { color: '#81C784' }]}>
                  {indicadoresGerais.qtdConcluidos}
                </Text>
                <Text style={styles.statusLbl}>Concluídos</Text>
              </View>
              <View style={[styles.statusMini, { backgroundColor: cardBg }]}>
                <Text style={[styles.statusNum, { color: '#64B5F6' }]}>
                  {indicadoresGerais.qtdPendentes}
                </Text>
                <Text style={styles.statusLbl}>Agendados</Text>
              </View>
              <View style={[styles.statusMini, { backgroundColor: cardBg }]}>
                <Text style={[styles.statusNum, { color: '#FF8A80' }]}>
                  {indicadoresGerais.qtdCancelados}
                </Text>
                <Text style={styles.statusLbl}>Cancelados</Text>
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: cardBg }]}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Comissões e Desempenho da Equipe</Text>
                <TouchableOpacity
                  style={styles.filterPill}
                  onPress={() => setModalFuncionarioAberto(true)}
                >
                  <Text style={[styles.filterPillText, { color: accent }]}>
                    {funcionarioFiltroId === 'todos' ? 'Filtrar' : 'Filtrado'}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={accent} />
                </TouchableOpacity>
              </View>

              {equipeFiltrada.length === 0 ? (
                <Text style={styles.emptySmall}>Nenhuma profissional encontrada.</Text>
              ) : (
                equipeFiltrada.map((func) => (
                  <View key={func.id} style={styles.funcReportBox}>
                    <View style={styles.funcReportTop}>
                      <Text style={styles.funcReportName}>{func.nome}</Text>
                      <View style={[styles.rateBadge, { backgroundColor: accent }]}>
                        <Text style={styles.rateBadgeText}>{func.percentual}%</Text>
                      </View>
                    </View>

                    <Text style={styles.funcReportMeta}>
                      Faturamento gerado: {formatarMoeda(func.brutoConcluido)} (
                      {func.qtdConcluidos} concluído(s) • {func.qtdAgendados} futuro(s))
                    </Text>

                    <View style={styles.funcValuesRow}>
                      <View style={styles.funcValCell}>
                        <Text style={styles.funcValLbl}>Atual a Pagar</Text>
                        <Text style={[styles.funcValNum, { color: '#FFB74D' }]}>
                          {formatarMoeda(func.comissaoAtualPagar)}
                        </Text>
                      </View>

                      <View style={styles.funcValCell}>
                        <Text style={styles.funcValLbl}>Futuro Previsto</Text>
                        <Text style={[styles.funcValNum, { color: '#64B5F6' }]}>
                          {formatarMoeda(func.comissaoFutura)}
                        </Text>
                      </View>

                      <View style={styles.funcValCell}>
                        <Text style={styles.funcValLbl}>Já Pago</Text>
                        <Text style={[styles.funcValNum, { color: '#81C784' }]}>
                          {formatarMoeda(func.comissaoJaPaga)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))
              )}

              <Text style={styles.subSectionTitle}>
                Histórico de Pagamentos de Comissão ({pagamentosComissaoFiltrados.length})
              </Text>
              {pagamentosComissaoFiltrados.length === 0 ? (
                <Text style={styles.emptySmall}>
                  Nenhum pagamento de comissão registrado neste período.
                </Text>
              ) : (
                pagamentosComissaoFiltrados.map((pag) => (
                  <View key={pag.id} style={styles.pagRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pagTitle}>{pag.nomeProfissional}</Text>
                      <Text style={styles.pagSub}>
                        {pag.descricao} • {formatarDataBR(pag.data)}
                      </Text>
                    </View>
                    <Text style={[styles.pagValue, { color: '#81C784' }]}>
                      {formatarMoeda(pag.valor)}
                    </Text>
                  </View>
                ))
              )}
            </View>

            <View style={[styles.card, { backgroundColor: cardBg }]}>
              <Text style={styles.cardTitle}>Serviços Mais Realizados</Text>
              {indicadoresGerais.rankingServicos.length === 0 ? (
                <Text style={[styles.emptySmall, { marginTop: 8 }]}>
                  Nenhum serviço concluído neste período.
                </Text>
              ) : (
                indicadoresGerais.rankingServicos.map((srv, idx) => (
                  <View
                    key={srv.nome}
                    style={[
                      styles.srvRow,
                      idx === indicadoresGerais.rankingServicos.length - 1 &&
                        styles.srvRowLast,
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.srvName}>{srv.nome}</Text>
                      <Text style={styles.srvSub}>{srv.qtd} atendimento(s)</Text>
                    </View>
                    <Text style={[styles.srvVal, { color: accent }]}>
                      {formatarMoeda(srv.total)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      <Modal
        visible={modalFuncionarioAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalFuncionarioAberto(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setModalFuncionarioAberto(false)}
        >
          <Pressable
            style={[styles.modalCard, { backgroundColor: cardBg }]}
            onPress={() => {}}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: accent }]}>
                Filtrar Funcionária
              </Text>
              <TouchableOpacity onPress={() => setModalFuncionarioAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.optionRow,
                funcionarioFiltroId === 'todos' && {
                  borderColor: accent,
                  backgroundColor: 'rgba(255, 152, 185, 0.14)',
                },
              ]}
              onPress={() => {
                setFuncionarioFiltroId('todos');
                setModalFuncionarioAberto(false);
              }}
            >
              <Text
                style={[
                  styles.optionText,
                  funcionarioFiltroId === 'todos' && {
                    color: accent,
                    fontWeight: 'bold',
                  },
                ]}
              >
                Todas as Funcionárias
              </Text>
            </TouchableOpacity>

            {relatorioEquipe.map((func) => {
              const ativo = funcionarioFiltroId === func.id;
              return (
                <TouchableOpacity
                  key={func.id}
                  style={[
                    styles.optionRow,
                    ativo && {
                      borderColor: accent,
                      backgroundColor: 'rgba(255, 152, 185, 0.14)',
                    },
                  ]}
                  onPress={() => {
                    setFuncionarioFiltroId(func.id);
                    setModalFuncionarioAberto(false);
                  }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      ativo && { color: accent, fontWeight: 'bold' },
                    ]}
                  >
                    {func.nome}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      <BotaoAcessibilidade />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#2B2E2B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 96,
  },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
    gap: 6,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: 'center',
  },
  segmentText: {
    color: '#D1D1D1',
    fontSize: 13,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  heroCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    marginBottom: 12,
  },
  heroLabel: {
    color: '#D8D8D8',
    fontSize: 13,
    fontWeight: '600',
  },
  heroValue: {
    fontSize: 30,
    fontWeight: 'bold',
    marginTop: 6,
  },
  heroSub: {
    color: '#A8A8A8',
    fontSize: 12,
    marginTop: 4,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 14,
  },
  kpiBox: {
    width: '48.5%',
    backgroundColor: '#1E201E',
    borderRadius: 12,
    padding: 11,
  },
  kpiLabel: {
    color: '#B0B0B0',
    fontSize: 11,
  },
  kpiValue: {
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 4,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  statusMini: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  statusNum: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  statusLbl: {
    color: '#A8A8A8',
    fontSize: 11,
    marginTop: 2,
  },
  card: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
    flex: 1,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1E201E',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  funcReportBox: {
    backgroundColor: '#1E201E',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  funcReportTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  funcReportName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  rateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  rateBadgeText: {
    color: '#1E201E',
    fontSize: 11,
    fontWeight: 'bold',
  },
  funcReportMeta: {
    color: '#A8A8A8',
    fontSize: 11,
    marginTop: 4,
  },
  funcValuesRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  funcValCell: {
    flex: 1,
  },
  funcValLbl: {
    color: '#8E8E93',
    fontSize: 10,
  },
  funcValNum: {
    fontSize: 13,
    fontWeight: 'bold',
    marginTop: 2,
  },
  subSectionTitle: {
    color: '#E0E0E0',
    fontSize: 13,
    fontWeight: 'bold',
    marginTop: 8,
    marginBottom: 8,
  },
  emptySmall: {
    color: '#8E8E93',
    fontSize: 12,
  },
  pagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E201E',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
    gap: 8,
  },
  pagTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  pagSub: {
    color: '#9E9E9E',
    fontSize: 11,
    marginTop: 2,
  },
  pagValue: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  srvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  srvRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  srvName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  srvSub: {
    color: '#9E9E9E',
    fontSize: 11,
    marginTop: 2,
  },
  srvVal: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
  },
  optionRow: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#383B38',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    marginBottom: 8,
  },
  optionText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
});