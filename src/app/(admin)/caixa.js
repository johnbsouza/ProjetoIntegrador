import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
  formatarDataChave,
  normalizarTexto,
  obterDataChaveAgendamento,
  obterHoraAgendamento,
  parseDataChave,
  parseNumeroMonetario,
  pertenceAoProfissional,
} from '../../utils/agendaLirium';

export default function AdminCaixaScreen() {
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

  const [funcionarioSelecionadoId, setFuncionarioSelecionadoId] = useState('todos');
  const [modalFuncionarioAberto, setModalFuncionarioAberto] = useState(false);

  const [abaHistorico, setAbaHistorico] = useState('todos');
  const [pagandoComissao, setPagandoComissao] = useState(false);

  const [modalLancamentoAberto, setModalLancamentoAberto] = useState(false);
  const [tipoLancamento, setTipoLancamento] = useState('entrada');
  const [descricaoLancamento, setDescricaoLancamento] = useState('');
  const [valorLancamento, setValorLancamento] = useState('');
  const [salvandoLancamento, setSalvandoLancamento] = useState(false);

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

  const profissionais = useMemo(() => {
    return usuarios.filter((u) => {
      const nivel = normalizarTexto(u.nivelAcesso || u.cargo || u.role);
      return nivel === 'profissional' || nivel === 'funcionario';
    });
  }, [usuarios]);

  const funcionarioSelecionadoObj = useMemo(
    () => profissionais.find((p) => p.id === funcionarioSelecionadoId) || null,
    [profissionais, funcionarioSelecionadoId]
  );

  const dadosFuncionarios = useMemo(() => {
    return profissionais.map((prof) => {
      const referencia = {
        ids: [prof.id, prof.uid, prof.userId].filter(Boolean),
        uid: prof.uid || prof.id,
        docId: prof.id,
        email: prof.email || null,
        nome: prof.nome || null,
      };

      const percentualPadrao = extrairPercentualComissao(prof, 50);

      let atualPagar = 0;
      let futuroPrevisto = 0;
      let jaPago = 0;
      let qtdConcluidosPendentes = 0;
      let qtdFuturos = 0;
      let qtdPagos = 0;
      const itensPendentesPagamento = [];
      const itensFuturos = [];

      agendamentos.forEach((item) => {
        if (!agendamentoOcupaHorario(item)) return;
        if (!pertenceAoProfissional(item, referencia)) return;

        const valorServico = extrairValorServico(item);
        const percItem =
          item.comissaoPercentual !== undefined && item.comissaoPercentual !== null
            ? Number(item.comissaoPercentual)
            : percentualPadrao;

        const valorComissao =
          agendamentoEstaConcluido(item) && Number(item.valorComissao) > 0
            ? Number(item.valorComissao)
            : Number(((valorServico * percItem) / 100).toFixed(2));

        const registroComissao = {
          ...item,
          valorServico,
          percItem,
          valorComissao,
        };

        if (agendamentoEstaConcluido(item)) {
          if (item.comissaoPaga) {
            jaPago += valorComissao;
            qtdPagos += 1;
          } else {
            atualPagar += valorComissao;
            qtdConcluidosPendentes += 1;
            itensPendentesPagamento.push(registroComissao);
          }
        } else {
          futuroPrevisto += valorComissao;
          qtdFuturos += 1;
          itensFuturos.push(registroComissao);
        }
      });

      const pagamentosRegistrados = movimentosCaixa
        .filter((mov) => {
          if (mov.origem !== 'pagamento_comissao') return false;
          if (mov.profissionalId && referencia.ids.includes(String(mov.profissionalId))) {
            return true;
          }
          const nomeMov = normalizarTexto(mov.profissionalNome);
          const nomeProf = normalizarTexto(prof.nome);
          return nomeMov && nomeProf && nomeMov === nomeProf;
        })
        .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

      return {
        id: prof.id,
        uid: prof.uid || prof.id,
        nome: prof.nome || prof.email || 'Profissional',
        email: prof.email || '',
        percentual: percentualPadrao,
        atualPagar,
        futuroPrevisto,
        jaPago,
        qtdConcluidosPendentes,
        qtdFuturos,
        qtdPagos,
        itensPendentesPagamento,
        itensFuturos,
        pagamentosRegistrados,
      };
    });
  }, [profissionais, agendamentos, movimentosCaixa]);

  const resumoGeralCaixa = useMemo(() => {
    const concluidos = agendamentos.filter(agendamentoEstaConcluido);
    const receitaServicos = concluidos.reduce(
      (acc, item) => acc + extrairValorServico(item),
      0
    );

    let entradasManuais = 0;
    let saidasCaixa = 0;

    movimentosCaixa.forEach((mov) => {
      const tipo = normalizarTexto(mov.tipo);
      const valor = parseNumeroMonetario(mov.valor);
      if (tipo === 'saida' || tipo === 'despesa') {
        saidasCaixa += valor;
      } else if (mov.origem !== 'agendamento' && !String(mov.id).startsWith('agendamento_')) {
        entradasManuais += valor;
      }
    });

    const totalDespesas = despesas.reduce(
      (acc, d) => acc + parseNumeroMonetario(d.valor),
      0
    );

    const totalEntradas = receitaServicos + entradasManuais;
    const totalSaidas = saidasCaixa + totalDespesas;
    const saldoCaixa = totalEntradas - totalSaidas;

    const totalAtualPagar = dadosFuncionarios.reduce((acc, f) => acc + f.atualPagar, 0);
    const totalFuturoPrevisto = dadosFuncionarios.reduce(
      (acc, f) => acc + f.futuroPrevisto,
      0
    );
    const totalJaPago = dadosFuncionarios.reduce((acc, f) => acc + f.jaPago, 0);

    return {
      totalEntradas,
      totalSaidas,
      saldoCaixa,
      totalAtualPagar,
      totalFuturoPrevisto,
      totalJaPago,
    };
  }, [agendamentos, movimentosCaixa, despesas, dadosFuncionarios]);

  const painelComissaoAtivo = useMemo(() => {
    if (funcionarioSelecionadoId === 'todos') {
      return {
        modoTodos: true,
        nome: 'Todas as Funcionárias',
        atualPagar: resumoGeralCaixa.totalAtualPagar,
        futuroPrevisto: resumoGeralCaixa.totalFuturoPrevisto,
        jaPago: resumoGeralCaixa.totalJaPago,
        itensPendentesPagamento: [],
        itensFuturos: dadosFuncionarios.flatMap((f) => f.itensFuturos),
        pagamentosRegistrados: movimentosCaixa
          .filter((m) => m.origem === 'pagamento_comissao')
          .sort((a, b) => String(b.data || '').localeCompare(String(a.data || ''))),
      };
    }

    const encontrado = dadosFuncionarios.find((f) => f.id === funcionarioSelecionadoId);
    return {
      modoTodos: false,
      ...(encontrado || {
        id: funcionarioSelecionadoId,
        nome: 'Funcionária',
        percentual: 50,
        atualPagar: 0,
        futuroPrevisto: 0,
        jaPago: 0,
        itensPendentesPagamento: [],
        itensFuturos: [],
        pagamentosRegistrados: [],
      }),
    };
  }, [funcionarioSelecionadoId, dadosFuncionarios, resumoGeralCaixa, movimentosCaixa]);

  const historicoMovimentos = useMemo(() => {
    const lista = [];

    agendamentos.filter(agendamentoEstaConcluido).forEach((item) => {
      lista.push({
        id: `ag_${item.id}`,
        tipo: 'entrada',
        categoria: 'Serviço Concluído',
        descricao: `${item.servicoNome || 'Atendimento'} • ${item.clienteNome || 'Cliente'}`,
        detalhe: `Profissional: ${item.profissionalNome || 'Não informada'}`,
        valor: extrairValorServico(item),
        data: item.dataChave || '',
        hora: item.horaFormatada || '',
      });
    });

    movimentosCaixa.forEach((mov) => {
      if (mov.origem === 'agendamento' || String(mov.id).startsWith('agendamento_')) {
        return;
      }
      const isSaida = normalizarTexto(mov.tipo) === 'saida';
      lista.push({
        id: `cx_${mov.id}`,
        tipo: isSaida ? 'saida' : 'entrada',
        categoria:
          mov.origem === 'pagamento_comissao'
            ? 'Pagamento de Comissão'
            : isSaida
              ? 'Saída de Caixa'
              : 'Entrada Manual',
        descricao: mov.descricao || 'Movimentação',
        detalhe: mov.profissionalNome ? `Profissional: ${mov.profissionalNome}` : '',
        valor: parseNumeroMonetario(mov.valor),
        data: mov.data || '',
        hora: '',
      });
    });

    despesas.forEach((desp) => {
      lista.push({
        id: `dp_${desp.id}`,
        tipo: 'saida',
        categoria: 'Despesa Operacional',
        descricao: desp.descricao || desp.nome || 'Despesa',
        detalhe: desp.categoria || '',
        valor: parseNumeroMonetario(desp.valor),
        data: desp.data || '',
        hora: '',
      });
    });

    const ordenado = lista.sort((a, b) =>
      `${b.data} ${b.hora}`.localeCompare(`${a.data} ${a.hora}`)
    );

    if (abaHistorico === 'entradas') {
      return ordenado.filter((i) => i.tipo === 'entrada');
    }
    if (abaHistorico === 'saidas') {
      return ordenado.filter((i) => i.tipo === 'saida');
    }
    return ordenado;
  }, [agendamentos, movimentosCaixa, despesas, abaHistorico]);

  function formatarMoeda(valor) {
    const num = Number(valor) || 0;
    return `R$ ${num.toFixed(2).replace('.', ',')}`;
  }

  function formatarDataBR(dataChave) {
    const dt = parseDataChave(dataChave);
    if (!dt) return dataChave || 'Hoje';
    return dt.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  function confirmarPagamentoComissao() {
    if (painelComissaoAtivo.modoTodos || painelComissaoAtivo.atualPagar <= 0) return;

    Alert.alert(
      'Confirmar Pagamento',
      `Deseja registrar o pagamento de ${formatarMoeda(
        painelComissaoAtivo.atualPagar
      )} para ${painelComissaoAtivo.nome}? O valor será lançado como saída no caixa.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar Pagamento',
          onPress: executarPagamentoComissao,
        },
      ]
    );
  }

  async function executarPagamentoComissao() {
    setPagandoComissao(true);
    try {
      const batch = writeBatch(db);
      const hojeChave = formatarDataChave(new Date());

      painelComissaoAtivo.itensPendentesPagamento.forEach((item) => {
        batch.update(doc(db, 'agendamentos', item.id), {
          comissaoPaga: true,
          comissaoPagaEm: serverTimestamp(),
          valorComissao: item.valorComissao,
          comissaoPercentual: item.percItem,
        });
      });

      const novoMovRef = doc(collection(db, 'caixa'));
      batch.set(novoMovRef, {
        tipo: 'saida',
        origem: 'pagamento_comissao',
        descricao: `Comissão paga (${painelComissaoAtivo.itensPendentesPagamento.length} atendimento(s))`,
        profissionalId: painelComissaoAtivo.id,
        profissionalNome: painelComissaoAtivo.nome,
        valor: Number(painelComissaoAtivo.atualPagar.toFixed(2)),
        qtdAtendimentos: painelComissaoAtivo.itensPendentesPagamento.length,
        data: hojeChave,
        criadoEm: serverTimestamp(),
      });

      await batch.commit();
      Alert.alert('Sucesso', 'Pagamento de comissão registrado no caixa.');
    } catch (erro) {
      console.error('Erro ao registrar pagamento de comissão:', erro);
      Alert.alert('Erro', 'Não foi possível registrar o pagamento.');
    } finally {
      setPagandoComissao(false);
    }
  }

  async function salvarLancamentoManual() {
    const valorNum = parseNumeroMonetario(valorLancamento);
    if (!descricaoLancamento.trim() || valorNum <= 0) {
      Alert.alert('Atenção', 'Preencha a descrição e um valor maior que zero.');
      return;
    }

    setSalvandoLancamento(true);
    try {
      await addDoc(collection(db, 'caixa'), {
        tipo: tipoLancamento,
        origem: 'manual',
        descricao: descricaoLancamento.trim(),
        valor: Number(valorNum.toFixed(2)),
        data: formatarDataChave(new Date()),
        criadoEm: serverTimestamp(),
      });

      setDescricaoLancamento('');
      setValorLancamento('');
      setModalLancamentoAberto(false);
    } catch (erro) {
      console.error('Erro ao lançar no caixa:', erro);
      Alert.alert('Erro', 'Não foi possível salvar a movimentação.');
    } finally {
      setSalvandoLancamento(false);
    }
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
        <Text style={[styles.appBarTitle, { color: accent }]}>Caixa e Comissões</Text>
        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: accent }]}
          onPress={() => setModalLancamentoAberto(true)}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={22} color="#1E201E" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.saldoCard, { backgroundColor: cardBg, borderColor: accent }]}>
          <Text style={styles.saldoLabel}>Saldo em Caixa</Text>
          <Text style={[styles.saldoValue, { color: accent }]}>
            {formatarMoeda(resumoGeralCaixa.saldoCaixa)}
          </Text>

          <View style={styles.saldoSplitRow}>
            <View style={styles.saldoMiniBox}>
              <Text style={styles.saldoMiniLabel}>Total Entradas</Text>
              <Text style={[styles.saldoMiniValue, { color: '#81C784' }]}>
                {formatarMoeda(resumoGeralCaixa.totalEntradas)}
              </Text>
            </View>
            <View style={styles.saldoMiniBox}>
              <Text style={styles.saldoMiniLabel}>Total Saídas</Text>
              <Text style={[styles.saldoMiniValue, { color: '#FF8A80' }]}>
                {formatarMoeda(resumoGeralCaixa.totalSaidas)}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: cardBg }]}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="people-outline" size={18} color={accent} />
            <Text style={styles.cardTitle}>Comissões por Funcionária</Text>
          </View>

          <TouchableOpacity
            style={styles.selectBox}
            onPress={() => setModalFuncionarioAberto(true)}
            activeOpacity={0.85}
          >
            <View style={styles.selectLeft}>
              <Ionicons name="person-outline" size={18} color={accent} />
              <Text numberOfLines={1} style={styles.selectValue}>
                {funcionarioSelecionadoId === 'todos'
                  ? 'Todas as Funcionárias'
                  : `${funcionarioSelecionadoObj?.nome || 'Funcionária'} (${
                      painelComissaoAtivo.percentual || 50
                    }%)`}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={20} color="#BDBDBD" />
          </TouchableOpacity>

          <View style={styles.comissaoMetricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>Atual a Pagar</Text>
              <Text style={[styles.metricValue, { color: '#FFB74D' }]}>
                {formatarMoeda(painelComissaoAtivo.atualPagar)}
              </Text>
              <Text style={styles.metricHint}>Concluídos</Text>
            </View>

            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>Futuro Previsto</Text>
              <Text style={[styles.metricValue, { color: '#64B5F6' }]}>
                {formatarMoeda(painelComissaoAtivo.futuroPrevisto)}
              </Text>
              <Text style={styles.metricHint}>Agendados</Text>
            </View>

            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>Já Pago</Text>
              <Text style={[styles.metricValue, { color: '#81C784' }]}>
                {formatarMoeda(painelComissaoAtivo.jaPago)}
              </Text>
              <Text style={styles.metricHint}>Quitado</Text>
            </View>
          </View>

          {painelComissaoAtivo.modoTodos ? (
            <View style={styles.listaResumoEquipe}>
              {dadosFuncionarios.map((func, idx) => (
                <TouchableOpacity
                  key={func.id}
                  style={[
                    styles.funcRow,
                    idx === dadosFuncionarios.length - 1 && styles.funcRowLast,
                  ]}
                  onPress={() => setFuncionarioSelecionadoId(func.id)}
                  activeOpacity={0.8}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.funcName}>{func.nome}</Text>
                    <Text style={styles.funcSub}>
                      Taxa: {func.percentual}% • Futuro:{' '}
                      {formatarMoeda(func.futuroPrevisto)} • Pago:{' '}
                      {formatarMoeda(func.jaPago)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.funcAtualVal, { color: '#FFB74D' }]}>
                      {formatarMoeda(func.atualPagar)}
                    </Text>
                    <Text style={styles.funcAtualHint}>a pagar</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={styles.detalheFuncWrap}>
              {painelComissaoAtivo.atualPagar > 0 && (
                <TouchableOpacity
                  style={[styles.payBtn, { backgroundColor: accent }]}
                  onPress={confirmarPagamentoComissao}
                  disabled={pagandoComissao}
                  activeOpacity={0.85}
                >
                  {pagandoComissao ? (
                    <ActivityIndicator color="#1E201E" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done-circle" size={18} color="#1E201E" />
                      <Text style={styles.payBtnText}>
                        Registrar Pagamento ({formatarMoeda(painelComissaoAtivo.atualPagar)})
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              <Text style={styles.subGroupTitle}>
                Atendimentos Pendentes de Pagamento (
                {painelComissaoAtivo.itensPendentesPagamento.length})
              </Text>
              {painelComissaoAtivo.itensPendentesPagamento.length === 0 ? (
                <Text style={styles.emptySmall}>Nenhuma comissão pendente.</Text>
              ) : (
                painelComissaoAtivo.itensPendentesPagamento.map((item) => (
                  <View key={item.id} style={styles.miniItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniItemTitle}>
                        {item.servicoNome || 'Serviço'} • {item.clienteNome || 'Cliente'}
                      </Text>
                      <Text style={styles.miniItemSub}>
                        {formatarDataBR(item.dataChave)} • Bruto:{' '}
                        {formatarMoeda(item.valorServico)} ({item.percItem}%)
                      </Text>
                    </View>
                    <Text style={[styles.miniItemAmount, { color: '#FFB74D' }]}>
                      {formatarMoeda(item.valorComissao)}
                    </Text>
                  </View>
                ))
              )}

              <Text style={styles.subGroupTitle}>
                Valores Futuros Agendados ({painelComissaoAtivo.itensFuturos.length})
              </Text>
              {painelComissaoAtivo.itensFuturos.length === 0 ? (
                <Text style={styles.emptySmall}>Nenhum agendamento futuro previsto.</Text>
              ) : (
                painelComissaoAtivo.itensFuturos.map((item) => (
                  <View key={item.id} style={styles.miniItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniItemTitle}>
                        {item.servicoNome || 'Serviço'} • {item.clienteNome || 'Cliente'}
                      </Text>
                      <Text style={styles.miniItemSub}>
                        {formatarDataBR(item.dataChave)} às {item.horaFormatada || '--:--'}
                      </Text>
                    </View>
                    <Text style={[styles.miniItemAmount, { color: '#64B5F6' }]}>
                      {formatarMoeda(item.valorComissao)}
                    </Text>
                  </View>
                ))
              )}

              <Text style={styles.subGroupTitle}>
                Histórico de Pagamentos ({painelComissaoAtivo.pagamentosRegistrados.length})
              </Text>
              {painelComissaoAtivo.pagamentosRegistrados.length === 0 ? (
                <Text style={styles.emptySmall}>Nenhum pagamento registrado ainda.</Text>
              ) : (
                painelComissaoAtivo.pagamentosRegistrados.map((pag) => (
                  <View key={pag.id} style={styles.miniItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniItemTitle}>{pag.descricao}</Text>
                      <Text style={styles.miniItemSub}>{formatarDataBR(pag.data)}</Text>
                    </View>
                    <Text style={[styles.miniItemAmount, { color: '#81C784' }]}>
                      {formatarMoeda(pag.valor)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          )}
        </View>

        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>Movimentações do Caixa</Text>
          <View style={[styles.filterBar, { backgroundColor: cardBg }]}>
            {[
              { key: 'todos', label: 'Todos' },
              { key: 'entradas', label: 'Entradas' },
              { key: 'saidas', label: 'Saídas' },
            ].map((tab) => {
              const ativo = abaHistorico === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.filterBtn, ativo && { backgroundColor: accent }]}
                  onPress={() => setAbaHistorico(tab.key)}
                >
                  <Text style={[styles.filterBtnText, ativo && styles.filterBtnTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 20 }} />
        ) : historicoMovimentos.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: cardBg }]}>
            <Text style={styles.emptyText}>Nenhuma movimentação registrada.</Text>
          </View>
        ) : (
          historicoMovimentos.map((mov) => {
            const entrada = mov.tipo === 'entrada';
            return (
              <View key={mov.id} style={[styles.movCard, { backgroundColor: cardBg }]}>
                <View style={styles.movTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.movCategory}>{mov.categoria}</Text>
                    <Text style={styles.movDesc}>{mov.descricao}</Text>
                    {!!mov.detalhe && <Text style={styles.movDetail}>{mov.detalhe}</Text>}
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        styles.movValue,
                        { color: entrada ? '#81C784' : '#FF8A80' },
                      ]}
                    >
                      {entrada ? '+ ' : '- '}
                      {formatarMoeda(mov.valor)}
                    </Text>
                    <Text style={styles.movDate}>{formatarDataBR(mov.data)}</Text>
                  </View>
                </View>
              </View>
            );
          })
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
                Selecionar Funcionária
              </Text>
              <TouchableOpacity onPress={() => setModalFuncionarioAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.optionRow,
                  funcionarioSelecionadoId === 'todos' && {
                    borderColor: accent,
                    backgroundColor: 'rgba(255, 152, 185, 0.14)',
                  },
                ]}
                onPress={() => {
                  setFuncionarioSelecionadoId('todos');
                  setModalFuncionarioAberto(false);
                }}
              >
                <Text
                  style={[
                    styles.optionText,
                    funcionarioSelecionadoId === 'todos' && {
                      color: accent,
                      fontWeight: 'bold',
                    },
                  ]}
                >
                  Todas as Funcionárias
                </Text>
                {funcionarioSelecionadoId === 'todos' && (
                  <Ionicons name="checkmark-circle" size={20} color={accent} />
                )}
              </TouchableOpacity>

              {dadosFuncionarios.map((func) => {
                const ativo = funcionarioSelecionadoId === func.id;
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
                      setFuncionarioSelecionadoId(func.id);
                      setModalFuncionarioAberto(false);
                    }}
                  >
                    <View>
                      <Text
                        style={[
                          styles.optionText,
                          ativo && { color: accent, fontWeight: 'bold' },
                        ]}
                      >
                        {func.nome}
                      </Text>
                      <Text style={styles.optionSub}>
                        A pagar: {formatarMoeda(func.atualPagar)} • Futuro:{' '}
                        {formatarMoeda(func.futuroPrevisto)}
                      </Text>
                    </View>
                    {ativo && (
                      <Ionicons name="checkmark-circle" size={20} color={accent} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={modalLancamentoAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalLancamentoAberto(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setModalLancamentoAberto(false)}
        >
          <Pressable
            style={[styles.modalCard, { backgroundColor: cardBg }]}
            onPress={() => {}}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: accent }]}>
                Nova Movimentação
              </Text>
              <TouchableOpacity onPress={() => setModalLancamentoAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.tipoRow}>
              {[
                { key: 'entrada', label: 'Entrada' },
                { key: 'saida', label: 'Saída' },
              ].map((t) => {
                const ativo = tipoLancamento === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.tipoBtn, ativo && { backgroundColor: accent }]}
                    onPress={() => setTipoLancamento(t.key)}
                  >
                    <Text style={[styles.tipoBtnText, ativo && styles.tipoBtnTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={styles.input}
              placeholder="Descrição (ex: Venda de esmalte, Compra de material)"
              placeholderTextColor="#8E8E93"
              value={descricaoLancamento}
              onChangeText={setDescricaoLancamento}
            />

            <TextInput
              style={styles.input}
              placeholder="Valor (ex: 50,00)"
              placeholderTextColor="#8E8E93"
              keyboardType="numeric"
              value={valorLancamento}
              onChangeText={setValorLancamento}
            />

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: accent }]}
              onPress={salvarLancamentoManual}
              disabled={salvandoLancamento}
            >
              {salvandoLancamento ? (
                <ActivityIndicator color="#1E201E" />
              ) : (
                <Text style={styles.saveBtnText}>Salvar no Caixa</Text>
              )}
            </TouchableOpacity>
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
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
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
  saldoCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  saldoLabel: {
    color: '#D8D8D8',
    fontSize: 13,
    fontWeight: '600',
  },
  saldoValue: {
    fontSize: 30,
    fontWeight: 'bold',
    marginTop: 6,
  },
  saldoSplitRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  saldoMiniBox: {
    flex: 1,
    backgroundColor: '#1E201E',
    borderRadius: 12,
    padding: 10,
  },
  saldoMiniLabel: {
    color: '#A8A8A8',
    fontSize: 11,
  },
  saldoMiniValue: {
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 4,
  },
  card: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 18,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#383B38',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 12,
  },
  selectLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  selectValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  comissaoMetricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  metricBox: {
    flex: 1,
    backgroundColor: '#1E201E',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  metricLabel: {
    color: '#BDBDBD',
    fontSize: 10,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 4,
  },
  metricHint: {
    color: '#8E8E93',
    fontSize: 10,
    marginTop: 2,
  },
  listaResumoEquipe: {
    marginTop: 4,
  },
  funcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.07)',
    gap: 8,
  },
  funcRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  funcName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  funcSub: {
    color: '#A8A8A8',
    fontSize: 11,
    marginTop: 2,
  },
  funcAtualVal: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  funcAtualHint: {
    color: '#8E8E93',
    fontSize: 10,
  },
  detalheFuncWrap: {
    marginTop: 4,
  },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 12,
  },
  payBtnText: {
    color: '#1E201E',
    fontSize: 13,
    fontWeight: 'bold',
  },
  subGroupTitle: {
    color: '#E0E0E0',
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 10,
    marginBottom: 6,
  },
  emptySmall: {
    color: '#8E8E93',
    fontSize: 12,
    marginBottom: 6,
  },
  miniItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E201E',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
    gap: 8,
  },
  miniItemTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  miniItemSub: {
    color: '#9E9E9E',
    fontSize: 11,
    marginTop: 2,
  },
  miniItemAmount: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  historyHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  filterBar: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  filterBtnText: {
    color: '#D1D1D1',
    fontSize: 12,
    fontWeight: '600',
  },
  filterBtnTextActive: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  emptyBox: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: '#9E9E9E',
    fontSize: 13,
  },
  movCard: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  movTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  movCategory: {
    color: '#9E9E9E',
    fontSize: 11,
    fontWeight: '600',
  },
  movDesc: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    marginTop: 2,
  },
  movDetail: {
    color: '#B0B0B0',
    fontSize: 12,
    marginTop: 3,
  },
  movValue: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  movDate: {
    color: '#8E8E93',
    fontSize: 11,
    marginTop: 4,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  optionSub: {
    color: '#B0B0B0',
    fontSize: 11,
    marginTop: 2,
  },
  tipoRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  tipoBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#383B38',
    alignItems: 'center',
  },
  tipoBtnText: {
    color: '#D1D1D1',
    fontSize: 13,
    fontWeight: '600',
  },
  tipoBtnTextActive: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  input: {
    backgroundColor: '#383B38',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  saveBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    color: '#1E201E',
    fontSize: 14,
    fontWeight: 'bold',
  },
});