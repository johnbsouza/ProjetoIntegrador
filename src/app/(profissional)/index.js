import { Ionicons } from '@expo/vector-icons';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import {
  agendamentoOcupaHorario,
  concluirAgendamentoComComissao,
  diaEstaAberto,
  extrairPercentualComissao,
  formatarDataChave,
  formatarMesChave,
  gerarSlotsMeiaHora,
  normalizarTexto,
  observarAgendamentosProfissional,
  observarHorariosOcupadosProfissional,
  parseDataChave,
} from '../../utils/agendaLirium';

const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function ProfissionalAgendaScreen() {
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [usuarioAuth, setUsuarioAuth] = useState(() => auth.currentUser);
  const [perfilProfissional, setPerfilProfissional] = useState(null);
  const [modoFiltro, setModoFiltro] = useState('dia');
  const [dataSelecionada, setDataSelecionada] = useState(() => {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12, 0, 0);
  });
  const [agendamentos, setAgendamentos] = useState([]);
  const [horariosIndisponiveisSet, setHorariosIndisponiveisSet] = useState(() => new Set());
  const [carregando, setCarregando] = useState(true);
  const [atualizandoId, setAtualizandoId] = useState(null);

  const [modalCalendarioAberto, setModalCalendarioAberto] = useState(false);
  const [mesCalendario, setMesCalendario] = useState(() => {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  });

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
      if (!user) {
        setPerfilProfissional(null);
        setAgendamentos([]);
        setHorariosIndisponiveisSet(new Set());
        setCarregando(false);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    let ativo = true;

    async function resolverPerfil() {
      if (!usuarioAuth) return;
      try {
        const snap = await getDocs(collection(db, 'usuarios'));
        if (!ativo || !auth.currentUser) return;

        const emailAuth = normalizarTexto(usuarioAuth.email);
        const encontrado = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .find(
            (u) =>
              u.id === usuarioAuth.uid ||
              u.uid === usuarioAuth.uid ||
              (emailAuth && normalizarTexto(u.email) === emailAuth)
          );
        setPerfilProfissional(encontrado || null);
      } catch (erro) {
        if (ativo && auth.currentUser && erro?.code !== 'permission-denied') {
          console.error('Erro ao buscar perfil da profissional:', erro);
        }
      }
    }

    resolverPerfil();

    return () => {
      ativo = false;
    };
  }, [usuarioAuth]);

  const referenciaProfissional = useMemo(() => {
    if (!usuarioAuth) return null;
    const ids = [
      usuarioAuth.uid,
      perfilProfissional?.id,
      perfilProfissional?.uid,
    ].filter(Boolean);

    return {
      ids,
      uid: usuarioAuth.uid,
      docId: perfilProfissional?.id || usuarioAuth.uid,
      email: usuarioAuth.email || perfilProfissional?.email || null,
      nome: perfilProfissional?.nome || usuarioAuth.displayName || null,
    };
  }, [usuarioAuth, perfilProfissional]);

  useEffect(() => {
    if (!referenciaProfissional) {
      setCarregando(false);
      return;
    }

    setCarregando(true);
    const unsub = observarAgendamentosProfissional(
      referenciaProfissional,
      (lista) => {
        if (!auth.currentUser) return;
        setAgendamentos(lista);
        setCarregando(false);
      },
      (erro) => {
        if (auth.currentUser && erro?.code !== 'permission-denied') {
          console.error('Erro ao carregar agenda da profissional:', erro);
        }
        setCarregando(false);
      }
    );

    return () => unsub();
  }, [referenciaProfissional]);

  const dataChaveAtual = useMemo(
    () => formatarDataChave(dataSelecionada),
    [dataSelecionada]
  );

  useEffect(() => {
    if (!referenciaProfissional || !dataChaveAtual) {
      setHorariosIndisponiveisSet(new Set());
      return;
    }

    const unsub = observarHorariosOcupadosProfissional(
      {
        id: referenciaProfissional.docId,
        uid: referenciaProfissional.uid,
        email: referenciaProfissional.email,
        nome: referenciaProfissional.nome,
      },
      dataChaveAtual,
      (ocupadosSet) => {
        if (!auth.currentUser) return;
        setHorariosIndisponiveisSet(ocupadosSet);
      }
    );

    return () => unsub();
  }, [referenciaProfissional, dataChaveAtual]);

  const mesChaveAtual = useMemo(
    () => formatarMesChave(dataSelecionada),
    [dataSelecionada]
  );

  const slotsDoDia = useMemo(
    () => gerarSlotsMeiaHora(dataSelecionada),
    [dataSelecionada]
  );

  const agendamentosDoDia = useMemo(
    () => agendamentos.filter((item) => item.dataChave === dataChaveAtual),
    [agendamentos, dataChaveAtual]
  );

  const mapaOcupadosDia = useMemo(() => {
    const mapa = new Map();
    agendamentosDoDia.forEach((item) => {
      if (agendamentoOcupaHorario(item) && item.horaFormatada) {
        mapa.set(item.horaFormatada, item);
      }
    });
    return mapa;
  }, [agendamentosDoDia]);

  const agendamentosFiltradosLista = useMemo(() => {
    if (modoFiltro === 'dia') {
      return agendamentosDoDia;
    }
    if (modoFiltro === 'mes') {
      return agendamentos.filter((item) =>
        String(item.dataChave || '').startsWith(mesChaveAtual)
      );
    }
    return agendamentos;
  }, [modoFiltro, agendamentos, agendamentosDoDia, mesChaveAtual]);

  const gradeDiasMes = useMemo(() => {
    const ano = mesCalendario.getFullYear();
    const mes = mesCalendario.getMonth();
    const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
    const totalDiasMes = new Date(ano, mes + 1, 0).getDate();

    const celulas = [];
    for (let i = 0; i < primeiroDiaSemana; i += 1) {
      celulas.push(null);
    }
    for (let dia = 1; dia <= totalDiasMes; dia += 1) {
      celulas.push(new Date(ano, mes, dia, 12, 0, 0));
    }
    while (celulas.length % 7 !== 0) {
      celulas.push(null);
    }
    return celulas;
  }, [mesCalendario]);

  function alterarDia(deltaDias) {
    setDataSelecionada((anterior) => {
      return new Date(
        anterior.getFullYear(),
        anterior.getMonth(),
        anterior.getDate() + deltaDias,
        12,
        0,
        0
      );
    });
  }

  function alterarMes(deltaMeses) {
    setDataSelecionada((anterior) => {
      return new Date(
        anterior.getFullYear(),
        anterior.getMonth() + deltaMeses,
        anterior.getDate(),
        12,
        0,
        0
      );
    });
  }

  function abrirSeletorCalendario() {
    setMesCalendario(
      new Date(dataSelecionada.getFullYear(), dataSelecionada.getMonth(), 1)
    );
    setModalCalendarioAberto(true);
  }

  function mudarMesCalendario(deltaMeses) {
    setMesCalendario(
      (anterior) => new Date(anterior.getFullYear(), anterior.getMonth() + deltaMeses, 1)
    );
  }

  async function alterarStatusAgendamento(item, novoStatus) {
    setAtualizandoId(item.id);
    try {
      if (novoStatus === 'concluido') {
        const percentualProf = extrairPercentualComissao(perfilProfissional, 50);
        await concluirAgendamentoComComissao(item, percentualProf);
      } else {
        await updateDoc(doc(db, 'agendamentos', item.id), {
          status: novoStatus,
        });
      }
    } catch (erro) {
      console.error('Erro ao atualizar status do agendamento:', erro);
      Alert.alert('Erro', 'Não foi possível atualizar o status do horário.');
    } finally {
      setAtualizandoId(null);
    }
  }

  function formatarDataExibicao(dataChave) {
    const dt = parseDataChave(dataChave);
    if (!dt) return dataChave || 'Sem data';
    return dt.toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
  }

  const labelDataCabecalho = dataSelecionada.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const labelMesCabecalho = dataSelecionada.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  const labelMesCalendario = mesCalendario.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topHeader}>
          <Text style={[styles.title, { color: accent }]}>Minha Agenda</Text>
          <Text style={styles.subtitle}>
            Seg a Sex • 08:00 às 20:00 (intervalos de 30 min)
          </Text>
        </View>

        <View style={[styles.segmentBar, { backgroundColor: cardBg }]}>
          {[
            { key: 'dia', label: 'Dia' },
            { key: 'mes', label: 'Mês' },
            { key: 'todos', label: 'Todos' },
          ].map((aba) => {
            const ativa = modoFiltro === aba.key;
            return (
              <TouchableOpacity
                key={aba.key}
                style={[styles.segmentBtn, ativa && { backgroundColor: accent }]}
                onPress={() => setModoFiltro(aba.key)}
                activeOpacity={0.85}
              >
                <Text style={[styles.segmentText, ativa && styles.segmentTextActive]}>
                  {aba.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {modoFiltro !== 'todos' && (
          <View style={[styles.dateNavigator, { backgroundColor: cardBg }]}>
            <TouchableOpacity
              style={styles.navArrow}
              onPress={() => (modoFiltro === 'dia' ? alterarDia(-1) : alterarMes(-1))}
            >
              <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dateCenter}
              onPress={abrirSeletorCalendario}
              activeOpacity={0.8}
            >
              <View style={styles.dateTitleRow}>
                <Ionicons name="calendar-outline" size={16} color={accent} />
                <Text style={styles.dateMainText} numberOfLines={1}>
                  {modoFiltro === 'dia' ? labelDataCabecalho : labelMesCabecalho}
                </Text>
              </View>
              <Text style={[styles.todayLink, { color: accent }]}>
                Toque para abrir mês e dia
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.navArrow}
              onPress={() => (modoFiltro === 'dia' ? alterarDia(1) : alterarMes(1))}
            >
              <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}

        <View style={[styles.slotsCard, { backgroundColor: cardBg }]}>
          <View style={styles.slotsHeader}>
            <Text style={styles.sectionTitle}>Grade do Dia ({dataChaveAtual})</Text>
            <Text style={styles.slotsCount}>
              {horariosIndisponiveisSet.size} indisponível(is)
            </Text>
          </View>

          {!diaEstaAberto(dataSelecionada) ? (
            <View style={styles.closedBox}>
              <Ionicons name="lock-closed-outline" size={24} color="#FF98B9" />
              <Text style={styles.closedTitle}>Fechado neste dia</Text>
              <Text style={styles.closedSub}>
                Atendimento de segunda a sexta-feira, das 08:00 às 20:00.
              </Text>
            </View>
          ) : (
            <View style={styles.slotsGrid}>
              {slotsDoDia.map((slot) => {
                const agendamentoNoSlot = mapaOcupadosDia.get(slot);
                const indisponivel =
                  Boolean(agendamentoNoSlot) || horariosIndisponiveisSet.has(slot);

                return (
                  <View
                    key={slot}
                    style={[
                      styles.slotPill,
                      indisponivel ? styles.slotOcupado : styles.slotLivre,
                    ]}
                  >
                    <Text
                      style={[
                        styles.slotHora,
                        indisponivel ? styles.slotHoraOcupado : styles.slotHoraLivre,
                      ]}
                    >
                      {slot}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.slotStatus,
                        indisponivel ? styles.slotStatusOcupado : styles.slotStatusLivre,
                      ]}
                    >
                      {agendamentoNoSlot
                        ? agendamentoNoSlot.clienteNome || 'Indisponível'
                        : indisponivel
                          ? 'Bloqueado'
                          : 'Livre'}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>
            {modoFiltro === 'dia'
              ? 'Atendimentos do Dia'
              : modoFiltro === 'mes'
                ? 'Atendimentos do Mês'
                : 'Todos os Agendamentos'}
          </Text>
          <Text style={styles.slotsCount}>
            {agendamentosFiltradosLista.length} registro(s)
          </Text>
        </View>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 24 }} />
        ) : agendamentosFiltradosLista.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: cardBg }]}>
            <Ionicons name="calendar-clear-outline" size={34} color="#8E8E93" />
            <Text style={styles.emptyText}>
              Nenhum agendamento encontrado para este filtro.
            </Text>
          </View>
        ) : (
          agendamentosFiltradosLista.map((item) => {
            const statusAtual = String(item.status || 'confirmado').toLowerCase();
            const cancelado = statusAtual === 'cancelado' || statusAtual === 'cancelada';
            const concluido = statusAtual === 'concluido' || statusAtual === 'concluído';
            const ocupando = atualizandoId === item.id;

            return (
              <View key={item.id} style={[styles.itemCard, { backgroundColor: cardBg }]}>
                <View style={styles.itemTop}>
                  <View>
                    <Text style={[styles.itemTime, { color: accent }]}>
                      {formatarDataExibicao(item.dataChave)} • {item.horaFormatada || '--:--'}
                    </Text>
                    <Text style={styles.itemClient}>
                      {item.clienteNome || item.nomeCliente || 'Cliente'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      cancelado
                        ? styles.badgeCancelado
                        : concluido
                          ? styles.badgeConcluido
                          : styles.badgeConfirmado,
                    ]}
                  >
                    <Text style={styles.statusBadgeText}>
                      {cancelado ? 'CANCELADO' : concluido ? 'CONCLUÍDO' : 'AGENDADO'}
                    </Text>
                  </View>
                </View>

                <Text style={styles.itemService}>
                  {item.servicoNome || item.servico || 'Serviço de Esmalteria'}
                </Text>

                {!cancelado && (
                  <View style={styles.actionsRow}>
                    {!concluido && (
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.btnConcluir]}
                        disabled={ocupando}
                        onPress={() => alterarStatusAgendamento(item, 'concluido')}
                      >
                        <Text style={styles.btnConcluirText}>Concluir</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[styles.actionBtn, styles.btnCancelar]}
                      disabled={ocupando}
                      onPress={() => alterarStatusAgendamento(item, 'cancelado')}
                    >
                      <Text style={styles.btnCancelarText}>Liberar horário</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal
        visible={modalCalendarioAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalCalendarioAberto(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setModalCalendarioAberto(false)}
        >
          <Pressable
            style={[styles.modalCard, { backgroundColor: cardBg }]}
            onPress={() => {}}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: accent }]}>
                Selecionar Mês e Dia
              </Text>
              <TouchableOpacity onPress={() => setModalCalendarioAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.calMonthHeader}>
              <TouchableOpacity
                style={styles.calMonthArrow}
                onPress={() => mudarMesCalendario(-1)}
              >
                <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>

              <Text style={styles.calMonthTitle}>{labelMesCalendario}</Text>

              <TouchableOpacity
                style={styles.calMonthArrow}
                onPress={() => mudarMesCalendario(1)}
              >
                <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.calWeekRow}>
              {DIAS_SEMANA_CURTOS.map((diaNome) => (
                <Text key={diaNome} style={styles.calWeekLabel}>
                  {diaNome}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {gradeDiasMes.map((dataCell, idx) => {
                if (!dataCell) {
                  return <View key={`vazio-${idx}`} style={styles.calDayCell} />;
                }

                const chaveCell = formatarDataChave(dataCell);
                const selecionado = chaveCell === dataChaveAtual;
                const aberto = diaEstaAberto(dataCell);

                return (
                  <TouchableOpacity
                    key={chaveCell}
                    onPress={() => {
                      setDataSelecionada(dataCell);
                      setModalCalendarioAberto(false);
                    }}
                    style={[
                      styles.calDayCell,
                      styles.calDayBtn,
                      !aberto && styles.calDayClosed,
                      selecionado && { backgroundColor: accent },
                    ]}
                  >
                    <Text
                      style={[
                        styles.calDayText,
                        !aberto && styles.calDayTextClosed,
                        selecionado && styles.calDayTextSelected,
                      ]}
                    >
                      {dataCell.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.calFooterRow}>
              <TouchableOpacity
                style={[styles.todayBtn, { borderColor: accent }]}
                onPress={() => {
                  const hoje = new Date();
                  setDataSelecionada(
                    new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12, 0, 0)
                  );
                  setModalCalendarioAberto(false);
                }}
              >
                <Text style={[styles.todayBtnText, { color: accent }]}>Ir para Hoje</Text>
              </TouchableOpacity>
              <Text style={styles.calLegend}>Sáb e Dom: Fechado</Text>
            </View>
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
  scrollContent: {
    padding: 18,
    paddingBottom: 96,
  },
  topHeader: {
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    marginTop: 4,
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
  dateNavigator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 14,
  },
  navArrow: {
    padding: 8,
  },
  dateCenter: {
    flex: 1,
    alignItems: 'center',
  },
  dateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateMainText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  todayLink: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  slotsCard: {
    borderRadius: 18,
    padding: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  slotsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  slotsCount: {
    color: '#B0B0B0',
    fontSize: 12,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotPill: {
    width: '31%',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 1,
  },
  slotLivre: {
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
    borderColor: 'rgba(76, 175, 80, 0.35)',
  },
  slotOcupado: {
    backgroundColor: 'rgba(255, 107, 107, 0.14)',
    borderColor: 'rgba(255, 107, 107, 0.45)',
  },
  slotHora: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  slotHoraLivre: {
    color: '#81C784',
  },
  slotHoraOcupado: {
    color: '#FF8A80',
  },
  slotStatus: {
    fontSize: 11,
    marginTop: 2,
  },
  slotStatusLivre: {
    color: '#C8E6C9',
  },
  slotStatusOcupado: {
    color: '#FFD1CC',
  },
  closedBox: {
    alignItems: 'center',
    paddingVertical: 18,
    gap: 6,
  },
  closedTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  closedSub: {
    color: '#B0B0B0',
    fontSize: 12,
    textAlign: 'center',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  emptyBox: {
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: '#9E9E9E',
    fontSize: 13,
    textAlign: 'center',
  },
  itemCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemTime: {
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  itemClient: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 2,
  },
  itemService: {
    color: '#D1D1D1',
    fontSize: 13,
    marginTop: 6,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeConfirmado: {
    backgroundColor: 'rgba(255, 152, 185, 0.2)',
  },
  badgeConcluido: {
    backgroundColor: 'rgba(76, 175, 80, 0.2)',
  },
  badgeCancelado: {
    backgroundColor: 'rgba(255, 107, 107, 0.2)',
  },
  statusBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  actionBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  btnConcluir: {
    backgroundColor: 'rgba(76, 175, 80, 0.22)',
  },
  btnConcluirText: {
    color: '#A5D6A7',
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnCancelar: {
    backgroundColor: 'rgba(255, 107, 107, 0.18)',
  },
  btnCancelarText: {
    color: '#FF8A80',
    fontSize: 12,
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
  calMonthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E201E',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  calMonthArrow: {
    padding: 6,
  },
  calMonthTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  calWeekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  calWeekLabel: {
    width: '14.28%',
    textAlign: 'center',
    color: '#A0A0A0',
    fontSize: 11,
    fontWeight: 'bold',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calDayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  calDayBtn: {
    borderRadius: 10,
    backgroundColor: '#383B38',
  },
  calDayClosed: {
    backgroundColor: 'transparent',
    opacity: 0.4,
  },
  calDayText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  calDayTextClosed: {
    color: '#8E8E93',
  },
  calDayTextSelected: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  calFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  todayBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  todayBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  calLegend: {
    color: '#9E9E9E',
    fontSize: 11,
  },
});