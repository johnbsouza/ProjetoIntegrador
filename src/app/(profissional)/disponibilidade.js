import { Ionicons } from '@expo/vector-icons';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
  diaEstaAberto,
  formatarDataChave,
  gerarSlotsMeiaHora,
  obterHoraAgendamento,
  pertenceAoProfissional,
} from '../../utils/agendaLirium';

const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function ProfissionalDisponibilidadeScreen() {
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [usuarioAuth, setUsuarioAuth] = useState(() => auth.currentUser);
  const [alertasAtivos, setAlertasAtivos] = useState(true);
  const [dataSelecionada, setDataSelecionada] = useState(() => new Date());

  const [modalCalendarioAberto, setModalCalendarioAberto] = useState(false);
  const [mesCalendario, setMesCalendario] = useState(() => {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  });

  const [diaInteiroBloqueado, setDiaInteiroBloqueado] = useState(false);
  const [horariosBloqueados, setHorariosBloqueados] = useState([]);
  const [agendamentosClientesDia, setAgendamentosClientesDia] = useState(() => new Map());
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
    });
    return () => unsubAuth();
  }, []);

  const dataChaveAtual = useMemo(
    () => formatarDataChave(dataSelecionada),
    [dataSelecionada]
  );

  const slotsDoDia = useMemo(
    () => gerarSlotsMeiaHora(dataSelecionada),
    [dataSelecionada]
  );

  useEffect(() => {
    if (!usuarioAuth?.uid || !dataChaveAtual) {
      setCarregando(false);
      return;
    }

    setCarregando(true);

    const bloqueioRef = doc(
      db,
      'bloqueiosAgenda',
      `${usuarioAuth.uid}_${dataChaveAtual}`
    );

    const unsubBloqueio = onSnapshot(
      bloqueioRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          setDiaInteiroBloqueado(false);
          setHorariosBloqueados([]);
        } else {
          const dados = docSnap.data();
          setDiaInteiroBloqueado(Boolean(dados.diaInteiroBloqueado));
          setHorariosBloqueados(
            Array.isArray(dados.horariosBloqueados) ? dados.horariosBloqueados : []
          );
        }
        setCarregando(false);
      },
      (erro) => {
        console.error('Erro ao carregar disponibilidade:', erro);
        setCarregando(false);
      }
    );

    const qAgendamentos = query(
      collection(db, 'agendamentos'),
      where('data', '==', dataChaveAtual)
    );

    const unsubAgendamentos = onSnapshot(qAgendamentos, (snapshot) => {
      const mapa = new Map();
      snapshot.docs.forEach((docSnap) => {
        const item = { id: docSnap.id, ...docSnap.data() };
        if (
          pertenceAoProfissional(item, usuarioAuth.uid, usuarioAuth.email) &&
          agendamentoOcupaHorario(item)
        ) {
          const hora = obterHoraAgendamento(item);
          if (hora) {
            mapa.set(hora, item);
          }
        }
      });
      setAgendamentosClientesDia(mapa);
    });

    return () => {
      unsubBloqueio();
      unsubAgendamentos();
    };
  }, [usuarioAuth?.uid, usuarioAuth?.email, dataChaveAtual]);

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
      const nova = new Date(anterior);
      nova.setDate(nova.getDate() + deltaDias);
      return nova;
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

  async function salvarEstadoBloqueio(novoDiaInteiro, novosHorarios) {
    if (!usuarioAuth?.uid) return;
    setSalvando(true);
    try {
      const bloqueioRef = doc(
        db,
        'bloqueiosAgenda',
        `${usuarioAuth.uid}_${dataChaveAtual}`
      );
      await setDoc(
        bloqueioRef,
        {
          profissionalId: usuarioAuth.uid,
          data: dataChaveAtual,
          diaInteiroBloqueado: novoDiaInteiro,
          horariosBloqueados: novosHorarios,
          atualizadoEm: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (erro) {
      console.error('Erro ao salvar bloqueio de agenda:', erro);
      Alert.alert('Erro', 'Não foi possível atualizar a disponibilidade.');
    } finally {
      setSalvando(false);
    }
  }

  async function alternarDiaInteiro() {
    if (!diaEstaAberto(dataSelecionada)) {
      Alert.alert('Dia fechado', 'Sábados e domingos já ficam fechados por padrão.');
      return;
    }
    const proximoEstado = !diaInteiroBloqueado;
    setDiaInteiroBloqueado(proximoEstado);
    await salvarEstadoBloqueio(proximoEstado, horariosBloqueados);
  }

  async function alternarSlotHorario(slot) {
    if (agendamentosClientesDia.has(slot)) {
      const ag = agendamentosClientesDia.get(slot);
      Alert.alert(
        'Horário com cliente agendada',
        `Este horário está reservado para ${
          ag?.clienteNome || 'uma cliente'
        }. Para liberar, cancele o atendimento na tela Minha Agenda.`
      );
      return;
    }

    if (diaInteiroBloqueado) {
      Alert.alert(
        'Dia inteiro bloqueado',
        'Desbloqueie o dia inteiro primeiro para gerenciar horários individuais.'
      );
      return;
    }

    const jaBloqueado = horariosBloqueados.includes(slot);
    const proximaLista = jaBloqueado
      ? horariosBloqueados.filter((h) => h !== slot)
      : [...horariosBloqueados, slot].sort();

    setHorariosBloqueados(proximaLista);
    await salvarEstadoBloqueio(false, proximaLista);
  }

  const dataFormatadaBR = dataSelecionada.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const labelDataCabecalho = dataSelecionada.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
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
        <View style={[styles.alertCard, { backgroundColor: cardBg }]}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.alertTitle}>Alertas de Agenda e Bloqueios</Text>
            <Text style={styles.alertSub}>
              Notificações locais ao alterar dias e horários
            </Text>
          </View>
          <Switch
            value={alertasAtivos}
            onValueChange={setAlertasAtivos}
            trackColor={{ false: '#555', true: accent }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Text style={[styles.sectionTitle, { color: accent }]}>
          1. Escolha o Mês e o Dia
        </Text>
        <View style={[styles.dateNavigator, { backgroundColor: cardBg }]}>
          <TouchableOpacity style={styles.navArrow} onPress={() => alterarDia(-1)}>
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
                {labelDataCabecalho}
              </Text>
            </View>
            <Text style={[styles.todayLink, { color: accent }]}>
              Toque aqui para abrir mês e dia
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.navArrow} onPress={() => alterarDia(1)}>
            <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={alternarDiaInteiro}
          disabled={salvando || !diaEstaAberto(dataSelecionada)}
          style={[
            styles.blockDayCard,
            { backgroundColor: cardBg },
            diaInteiroBloqueado && {
              borderColor: '#FF6B6B',
              backgroundColor: 'rgba(255, 107, 107, 0.14)',
            },
          ]}
        >
          <Ionicons
            name={diaInteiroBloqueado ? 'lock-closed' : 'calendar-outline'}
            size={24}
            color={diaInteiroBloqueado ? '#FF8A80' : accent}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.blockDayTitle}>
              {diaInteiroBloqueado
                ? `Dia Inteiro Bloqueado (${dataFormatadaBR})`
                : `Bloquear Dia Inteiro (${dataFormatadaBR})`}
            </Text>
            <Text style={styles.blockDaySub}>
              {diaInteiroBloqueado
                ? 'Toque novamente para liberar este dia na agenda'
                : 'Marca todo o dia como indisponível na agenda'}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.sectionRow}>
          <Text style={[styles.sectionTitle, { color: accent, marginBottom: 0 }]}>
            2. Bloquear ou Liberar Horários ({dataFormatadaBR})
          </Text>
          {salvando && <ActivityIndicator size="small" color={accent} />}
        </View>
        <Text style={styles.hoursHint}>
          Seg a Sex • 08:00 às 20:00 (intervalos de 30 minutos)
        </Text>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 24 }} />
        ) : !diaEstaAberto(dataSelecionada) ? (
          <View style={[styles.closedBox, { backgroundColor: cardBg }]}>
            <Ionicons name="lock-closed-outline" size={26} color={accent} />
            <Text style={styles.closedTitle}>Fechado neste dia</Text>
            <Text style={styles.closedSub}>
              Atendimento de segunda a sexta-feira, das 08:00 às 20:00.
            </Text>
          </View>
        ) : (
          <View style={styles.slotsGrid}>
            {slotsDoDia.map((slot) => {
              const agendamentoCliente = agendamentosClientesDia.get(slot);
              const ocupadoPorCliente = Boolean(agendamentoCliente);
              const bloqueadoManual =
                diaInteiroBloqueado || horariosBloqueados.includes(slot);

              return (
                <TouchableOpacity
                  key={slot}
                  activeOpacity={0.82}
                  onPress={() => alternarSlotHorario(slot)}
                  style={[
                    styles.slotCard,
                    { backgroundColor: cardBg },
                    ocupadoPorCliente
                      ? styles.slotAgendado
                      : bloqueadoManual
                        ? styles.slotBloqueado
                        : styles.slotDisponivel,
                  ]}
                >
                  <View style={styles.slotTopRow}>
                    <Ionicons
                      name={
                        ocupadoPorCliente
                          ? 'person'
                          : bloqueadoManual
                            ? 'close-circle-outline'
                            : 'checkmark-circle-outline'
                      }
                      size={16}
                      color={
                        ocupadoPorCliente
                          ? '#FFB74D'
                          : bloqueadoManual
                            ? '#FF8A80'
                            : '#81C784'
                      }
                    />
                    <Text style={styles.slotTime}>{slot}</Text>
                  </View>

                  <Text
                    numberOfLines={1}
                    style={[
                      styles.slotStatus,
                      ocupadoPorCliente
                        ? styles.statusAgendado
                        : bloqueadoManual
                          ? styles.statusBloqueado
                          : styles.statusDisponivel,
                    ]}
                  >
                    {ocupadoPorCliente
                      ? agendamentoCliente.clienteNome || 'Agendado'
                      : bloqueadoManual
                        ? 'Bloqueado'
                        : 'Disponível'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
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
                  setDataSelecionada(new Date());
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
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  alertTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  alertSub: {
    color: '#BDBDBD',
    fontSize: 12,
    marginTop: 3,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  hoursHint: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    marginBottom: 12,
  },
  dateNavigator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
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
  blockDayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 15,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 152, 185, 0.35)',
  },
  blockDayTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  blockDaySub: {
    color: '#BDBDBD',
    fontSize: 12,
    marginTop: 2,
  },
  closedBox: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  closedTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  closedSub: {
    color: '#B0B0B0',
    fontSize: 12,
    textAlign: 'center',
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotCard: {
    width: '31%',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  slotDisponivel: {
    borderColor: 'rgba(129, 199, 132, 0.35)',
  },
  slotBloqueado: {
    backgroundColor: 'rgba(255, 107, 107, 0.14)',
    borderColor: 'rgba(255, 107, 107, 0.45)',
  },
  slotAgendado: {
    backgroundColor: 'rgba(255, 183, 77, 0.14)',
    borderColor: 'rgba(255, 183, 77, 0.45)',
  },
  slotTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  slotTime: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  slotStatus: {
    fontSize: 11,
    marginTop: 3,
    fontWeight: '600',
  },
  statusDisponivel: {
    color: '#81C784',
  },
  statusBloqueado: {
    color: '#FF8A80',
  },
  statusAgendado: {
    color: '#FFB74D',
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