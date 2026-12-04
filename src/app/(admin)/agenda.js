import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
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
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BotaoAcessibilidade from '../../components/BotaoAcessibilidade';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import {
  agendamentoOcupaHorario,
  concluirAgendamentoComComissao,
  diaEstaAberto,
  extrairPercentualComissao,
  formatarDataChave,
  formatarMesChave,
  gerarSlotsMeiaHora,
  obterDataChaveAgendamento,
  obterHoraAgendamento,
  parseDataChave,
  pertenceAoProfissional,
} from '../../utils/agendaLirium';

const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function AdminAgendaScreen() {
  const navigation = useNavigation();
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [profissionais, setProfissionais] = useState([]);
  const [profissionalFiltroId, setProfissionalFiltroId] = useState('todas');
  const [modalProfissionalAberto, setModalProfissionalAberto] = useState(false);

  const [modoFiltro, setModoFiltro] = useState('dia');
  const [dataSelecionada, setDataSelecionada] = useState(() => {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12, 0, 0);
  });
  const [agendamentos, setAgendamentos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizandoId, setAtualizandoId] = useState(null);

  const [modalCalendarioAberto, setModalCalendarioAberto] = useState(false);
  const [mesCalendario, setMesCalendario] = useState(() => {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  });

  useEffect(() => {
    async function carregarProfissionais() {
      try {
        const snap = await getDocs(collection(db, 'usuarios'));
        const lista = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((u) => {
            const nivel = String(u.nivelAcesso || u.cargo || u.role || '').toLowerCase();
            return nivel === 'profissional' || nivel === 'funcionario';
          });
        setProfissionais(lista);
      } catch (erro) {
        console.error('Erro ao carregar profissionais:', erro);
      }
    }

    carregarProfissionais();
  }, []);

  useEffect(() => {
    setCarregando(true);
    const q = query(collection(db, 'agendamentos'));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const lista = snapshot.docs
          .map((docSnap) => {
            const dados = { id: docSnap.id, ...docSnap.data() };
            return {
              ...dados,
              dataChave: obterDataChaveAgendamento(dados),
              horaFormatada: obterHoraAgendamento(dados),
            };
          })
          .sort((a, b) => {
            const chaveA = `${a.dataChave || '9999-99-99'} ${a.horaFormatada || '99:99'}`;
            const chaveB = `${b.dataChave || '9999-99-99'} ${b.horaFormatada || '99:99'}`;
            return chaveA.localeCompare(chaveB);
          });

        setAgendamentos(lista);
        setCarregando(false);
      },
      (erro) => {
        console.error('Erro ao carregar agenda geral:', erro);
        setCarregando(false);
      }
    );

    return () => unsub();
  }, []);

  const profissionalSelecionadaObj = useMemo(
    () => profissionais.find((p) => p.id === profissionalFiltroId) || null,
    [profissionais, profissionalFiltroId]
  );

  const agendamentosPorProfissional = useMemo(() => {
    if (profissionalFiltroId === 'todas' || !profissionalSelecionadaObj) {
      return agendamentos;
    }
    return agendamentos.filter((item) =>
      pertenceAoProfissional(item, {
        ids: [
          profissionalSelecionadaObj.id,
          profissionalSelecionadaObj.uid,
          profissionalSelecionadaObj.userId,
        ].filter(Boolean),
        uid: profissionalSelecionadaObj.uid || profissionalSelecionadaObj.id,
        docId: profissionalSelecionadaObj.id,
        email: profissionalSelecionadaObj.email || null,
        nome: profissionalSelecionadaObj.nome || null,
      })
    );
  }, [agendamentos, profissionalFiltroId, profissionalSelecionadaObj]);

  const dataChaveAtual = useMemo(
    () => formatarDataChave(dataSelecionada),
    [dataSelecionada]
  );

  const mesChaveAtual = useMemo(
    () => formatarMesChave(dataSelecionada),
    [dataSelecionada]
  );

  const slotsDoDia = useMemo(
    () => gerarSlotsMeiaHora(dataSelecionada),
    [dataSelecionada]
  );

  const agendamentosDoDia = useMemo(
    () =>
      agendamentosPorProfissional.filter((item) => item.dataChave === dataChaveAtual),
    [agendamentosPorProfissional, dataChaveAtual]
  );

  const mapaOcupadosDia = useMemo(() => {
    const mapa = new Map();
    agendamentosDoDia.forEach((item) => {
      if (agendamentoOcupaHorario(item) && item.horaFormatada) {
        const existentes = mapa.get(item.horaFormatada) || [];
        existentes.push(item);
        mapa.set(item.horaFormatada, existentes);
      }
    });
    return mapa;
  }, [agendamentosDoDia]);

  const agendamentosFiltradosLista = useMemo(() => {
    if (modoFiltro === 'dia') {
      return agendamentosDoDia;
    }
    if (modoFiltro === 'mes') {
      return agendamentosPorProfissional.filter((item) =>
        String(item.dataChave || '').startsWith(mesChaveAtual)
      );
    }
    return agendamentosPorProfissional;
  }, [modoFiltro, agendamentosPorProfissional, agendamentosDoDia, mesChaveAtual]);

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
        const profEncontrado = profissionais.find((p) =>
          pertenceAoProfissional(item, {
            ids: [p.id, p.uid, p.userId].filter(Boolean),
            uid: p.uid || p.id,
            docId: p.id,
            email: p.email,
            nome: p.nome,
          })
        );
        const percentualProf = profEncontrado
          ? extrairPercentualComissao(profEncontrado, 50)
          : null;
        await concluirAgendamentoComComissao(item, percentualProf);
      } else {
        await updateDoc(doc(db, 'agendamentos', item.id), {
          status: novoStatus,
        });
      }
    } catch (erro) {
      console.error('Erro ao atualizar status:', erro);
      Alert.alert('Erro', 'Não foi possível atualizar o status do agendamento.');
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

  const labelDataCurta = dataSelecionada.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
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

  const totalOcupadosDia = agendamentosDoDia.filter(agendamentoOcupaHorario).length;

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
        <Text style={[styles.appBarTitle, { color: accent }]}>Agenda Geral</Text>
        <View style={styles.menuBtnPlaceholder} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.subtitle}>
            Seg a Sex • 08:00 às 20:00 • Intervalos de 30 minutos
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: cardBg }]}>
          <Text style={styles.sectionLabel}>1. Filtrar por Profissional</Text>
          <TouchableOpacity
            style={styles.selectBox}
            onPress={() => setModalProfissionalAberto(true)}
            activeOpacity={0.85}
          >
            <View style={styles.selectLeft}>
              <Ionicons name="people-outline" size={18} color={accent} />
              <Text numberOfLines={1} style={styles.selectValue}>
                {profissionalFiltroId === 'todas'
                  ? 'Todas as Profissionais'
                  : profissionalSelecionadaObj?.nome ||
                    profissionalSelecionadaObj?.email ||
                    'Profissional'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={20} color="#BDBDBD" />
          </TouchableOpacity>

          <Text style={styles.sectionLabel}>2. Período de Visualização</Text>
          <View style={styles.segmentBar}>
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
            <>
              <Text style={styles.sectionLabel}>3. Escolha o Mês e o Dia</Text>
              <View style={styles.dateBox}>
                <TouchableOpacity
                  style={styles.arrowBtn}
                  onPress={() => (modoFiltro === 'dia' ? alterarDia(-1) : alterarMes(-1))}
                >
                  <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.dateCenter}
                  onPress={abrirSeletorCalendario}
                  activeOpacity={0.8}
                >
                  <View style={styles.dateTitleRow}>
                    <Ionicons name="calendar-outline" size={16} color={accent} />
                    <Text numberOfLines={1} style={styles.dateText}>
                      {modoFiltro === 'dia' ? labelDataCabecalho : labelMesCabecalho}
                    </Text>
                  </View>
                  <Text style={[styles.dateKeyText, { color: accent }]}>
                    Toque aqui para abrir mês e dia
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.arrowBtn}
                  onPress={() => (modoFiltro === 'dia' ? alterarDia(1) : alterarMes(1))}
                >
                  <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </>
          )}

          <View style={styles.slotsHeaderRow}>
            <Text style={styles.sectionLabelInline}>
              4. Grade do Dia ({labelDataCurta})
            </Text>
            <Text style={styles.slotsBadgeCount}>
              {totalOcupadosDia} marcado(s)
            </Text>
          </View>

          {!diaEstaAberto(dataSelecionada) ? (
            <View style={styles.closedNotice}>
              <Ionicons name="lock-closed-outline" size={22} color={accent} />
              <Text style={styles.closedText}>
                Fechado neste dia. Atendimento de segunda a sexta (08:00 às 20:00).
              </Text>
            </View>
          ) : (
            <View style={styles.slotsGrid}>
              {slotsDoDia.map((slot) => {
                const listaNoSlot = mapaOcupadosDia.get(slot) || [];
                const ocupado = listaNoSlot.length > 0;
                const resumoSlot =
                  listaNoSlot.length === 1
                    ? listaNoSlot[0].clienteNome || 'Ocupado'
                    : listaNoSlot.length > 1
                      ? `${listaNoSlot.length} clientes`
                      : 'Livre';

                return (
                  <View
                    key={slot}
                    style={[
                      styles.slotBtn,
                      ocupado ? styles.slotOcupado : styles.slotDisponivel,
                    ]}
                  >
                    <Text
                      style={[
                        styles.slotTime,
                        ocupado ? styles.slotTimeOcupado : styles.slotTimeDisponivel,
                      ]}
                    >
                      {slot}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.slotSub,
                        ocupado ? styles.slotSubOcupado : styles.slotSubDisponivel,
                      ]}
                    >
                      {resumoSlot}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.listTitle}>
            {modoFiltro === 'dia'
              ? 'Agendamentos do Dia'
              : modoFiltro === 'mes'
                ? 'Agendamentos do Mês'
                : 'Todos os Agendamentos'}
          </Text>
          <Text style={styles.slotsBadgeCount}>
            {agendamentosFiltradosLista.length} registro(s)
          </Text>
        </View>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 24 }} />
        ) : agendamentosFiltradosLista.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: cardBg }]}>
            <Ionicons name="calendar-clear-outline" size={32} color="#8E8E93" />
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
                  <View style={{ flex: 1 }}>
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
                <Text style={styles.itemProf}>
                  Profissional: {item.profissionalNome || 'Não informada'}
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
        visible={modalProfissionalAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalProfissionalAberto(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setModalProfissionalAberto(false)}
        >
          <Pressable
            style={[styles.modalCard, { backgroundColor: cardBg }]}
            onPress={() => {}}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: accent }]}>
                Filtrar por Profissional
              </Text>
              <TouchableOpacity onPress={() => setModalProfissionalAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.optionRow,
                  profissionalFiltroId === 'todas' && {
                    borderColor: accent,
                    backgroundColor: 'rgba(255, 152, 185, 0.14)',
                  },
                ]}
                onPress={() => {
                  setProfissionalFiltroId('todas');
                  setModalProfissionalAberto(false);
                }}
              >
                <Text
                  style={[
                    styles.optionText,
                    profissionalFiltroId === 'todas' && {
                      color: accent,
                      fontWeight: 'bold',
                    },
                  ]}
                >
                  Todas as Profissionais
                </Text>
                {profissionalFiltroId === 'todas' && (
                  <Ionicons name="checkmark-circle" size={20} color={accent} />
                )}
              </TouchableOpacity>

              {profissionais.map((prof) => {
                const ativo = profissionalFiltroId === prof.id;
                return (
                  <TouchableOpacity
                    key={prof.id}
                    style={[
                      styles.optionRow,
                      ativo && {
                        borderColor: accent,
                        backgroundColor: 'rgba(255, 152, 185, 0.14)',
                      },
                    ]}
                    onPress={() => {
                      setProfissionalFiltroId(prof.id);
                      setModalProfissionalAberto(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        ativo && { color: accent, fontWeight: 'bold' },
                      ]}
                    >
                      {prof.nome || prof.email || 'Profissional'}
                    </Text>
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
  menuBtnPlaceholder: {
    width: 38,
    height: 38,
  },
  appBarTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 96,
  },
  header: {
    marginBottom: 14,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    textAlign: 'center',
  },
  card: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: 18,
  },
  sectionLabel: {
    color: '#D8D8D8',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 8,
  },
  slotsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    marginBottom: 8,
  },
  sectionLabelInline: {
    color: '#D8D8D8',
    fontSize: 13,
    fontWeight: '600',
  },
  slotsBadgeCount: {
    color: '#B0B0B0',
    fontSize: 12,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#383B38',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 4,
  },
  selectLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  selectValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  segmentBar: {
    flexDirection: 'row',
    backgroundColor: '#1E201E',
    borderRadius: 14,
    padding: 4,
    marginBottom: 4,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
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
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E201E',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  arrowBtn: {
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
  dateText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  dateKeyText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  closedNotice: {
    backgroundColor: 'rgba(255, 152, 185, 0.1)',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 6,
  },
  closedText: {
    color: '#F3D1DC',
    fontSize: 12,
    textAlign: 'center',
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotBtn: {
    width: '31%',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  slotDisponivel: {
    backgroundColor: '#383B38',
    borderColor: 'rgba(255,255,255,0.12)',
  },
  slotOcupado: {
    backgroundColor: 'rgba(255, 107, 107, 0.14)',
    borderColor: 'rgba(255, 107, 107, 0.45)',
  },
  slotTime: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  slotTimeDisponivel: {
    color: '#FFFFFF',
  },
  slotTimeOcupado: {
    color: '#FF8A80',
  },
  slotSub: {
    fontSize: 10,
    marginTop: 2,
  },
  slotSubDisponivel: {
    color: '#A5D6A7',
  },
  slotSubOcupado: {
    color: '#FFD1CC',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  listTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  emptyBox: {
    borderRadius: 16,
    padding: 26,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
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
    borderColor: 'rgba(255,255,255,0.08)',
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
  itemProf: {
    color: '#9E9E9E',
    fontSize: 12,
    marginTop: 3,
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
    maxHeight: '78%',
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
  modalList: {
    maxHeight: 320,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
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