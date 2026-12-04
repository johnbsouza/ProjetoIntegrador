import { Ionicons } from '@expo/vector-icons';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  getDocs,
  serverTimestamp,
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
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';
import {
  diaEstaAberto,
  extrairPercentualComissao,
  formatarDataChave,
  gerarSlotsMeiaHora,
  observarHorariosOcupadosProfissional,
  parseNumeroMonetario,
} from '../../utils/agendaLirium';

const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export default function ClienteAgendarScreen() {
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [usuarioAuth, setUsuarioAuth] = useState(() => auth.currentUser);
  const [profissionais, setProfissionais] = useState([]);
  const [servicos, setServicos] = useState([]);
  const [carregandoCatalogo, setCarregandoCatalogo] = useState(true);

  const [profissionalSelecionado, setProfissionalSelecionado] = useState(null);
  const [servicosSelecionados, setServicosSelecionados] = useState([]);
  const [dataSelecionada, setDataSelecionada] = useState(() => {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12, 0, 0);
  });
  const [horaSelecionada, setHoraSelecionada] = useState('');

  const [modalProfissionalAberto, setModalProfissionalAberto] = useState(false);
  const [modalServicoAberto, setModalServicoAberto] = useState(false);
  const [modalCalendarioAberto, setModalCalendarioAberto] = useState(false);
  const [mesCalendario, setMesCalendario] = useState(() => {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  });

  const [horariosOcupados, setHorariosOcupados] = useState(() => new Set());
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    async function carregarDados() {
      setCarregandoCatalogo(true);
      try {
        const [snapUsuarios, snapServicos] = await Promise.all([
          getDocs(collection(db, 'usuarios')),
          getDocs(collection(db, 'servicos')),
        ]);

        const listaProf = snapUsuarios.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((u) => {
            const nivel = String(u.nivelAcesso || u.cargo || u.role || '').toLowerCase();
            return nivel === 'profissional' || nivel === 'funcionario';
          });

        const listaServ = snapServicos.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));

        setProfissionais(listaProf);
        setServicos(listaServ);

        if (listaProf.length > 0) {
          setProfissionalSelecionado(listaProf[0]);
        }
        if (listaServ.length > 0) {
          setServicosSelecionados([listaServ[0]]);
        }
      } catch (erro) {
        console.error('Erro ao carregar profissionais e serviços:', erro);
      } finally {
        setCarregandoCatalogo(false);
      }
    }

    carregarDados();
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
    setHoraSelecionada('');

    if (!profissionalSelecionado || !dataChaveAtual || !diaEstaAberto(dataSelecionada)) {
      setHorariosOcupados(new Set());
      return;
    }

    const unsub = observarHorariosOcupadosProfissional(
      profissionalSelecionado,
      dataChaveAtual,
      (ocupadosSet) => {
        setHorariosOcupados(ocupadosSet);
      },
      (erro) => {
        console.error('Erro ao observar horários ocupados:', erro);
      }
    );

    return () => unsub();
  }, [profissionalSelecionado, dataChaveAtual, dataSelecionada]);

  function alternarServico(servicoItem) {
    setServicosSelecionados((anteriores) => {
      const jaExiste = anteriores.some((item) => item.id === servicoItem.id);
      if (jaExiste) {
        return anteriores.filter((item) => item.id !== servicoItem.id);
      }
      return [...anteriores, servicoItem];
    });
  }

  const valorTotalServicos = useMemo(() => {
    return servicosSelecionados.reduce((acc, item) => {
      const preco =
        parseNumeroMonetario(item?.preco) ||
        parseNumeroMonetario(item?.valor) ||
        parseNumeroMonetario(item?.precoServico);
      return acc + preco;
    }, 0);
  }, [servicosSelecionados]);

  const nomesServicosCombinados = useMemo(() => {
    if (servicosSelecionados.length === 0) return '';
    return servicosSelecionados
      .map((item) => item.nome || item.titulo || 'Serviço')
      .join(' + ');
  }, [servicosSelecionados]);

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

  function abrirSeletorCalendario() {
    setMesCalendario(
      new Date(dataSelecionada.getFullYear(), dataSelecionada.getMonth(), 1)
    );
    setModalCalendarioAberto(true);
  }

  function mudarMesCalendario(deltaMeses) {
    setMesCalendario((anterior) => {
      return new Date(anterior.getFullYear(), anterior.getMonth() + deltaMeses, 1);
    });
  }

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

  async function confirmarAgendamento() {
    if (!usuarioAuth?.uid) {
      Alert.alert('Sessão necessária', 'Faça login novamente para concluir o agendamento.');
      return;
    }
    if (!profissionalSelecionado) {
      Alert.alert('Selecione um profissional', 'Escolha quem fará o atendimento.');
      return;
    }
    if (servicos.length > 0 && servicosSelecionados.length === 0) {
      Alert.alert('Selecione ao menos um serviço', 'Escolha um ou mais serviços para agendar.');
      return;
    }
    if (!diaEstaAberto(dataSelecionada)) {
      Alert.alert('Dia fechado', 'Atendemos de segunda a sexta-feira, das 08:00 às 20:00.');
      return;
    }
    if (!horaSelecionada) {
      Alert.alert('Selecione um horário', 'Escolha um horário disponível de 30 em 30 minutos.');
      return;
    }
    if (horariosOcupados.has(horaSelecionada)) {
      Alert.alert('Horário indisponível', 'Esse horário acabou de ser reservado. Escolha outro.');
      return;
    }

    setSalvando(true);
    try {
      const nomeCliente =
        usuarioAuth.displayName ||
        usuarioAuth.email?.split('@')[0] ||
        'Cliente';

      const listaServicosDetalhada = servicosSelecionados.map((item) => {
        const valorItem =
          parseNumeroMonetario(item?.preco) ||
          parseNumeroMonetario(item?.valor) ||
          parseNumeroMonetario(item?.precoServico);
        return {
          id: item.id,
          nome: item.nome || item.titulo || 'Serviço',
          valor: valorItem,
        };
      });

      const uidProfReal =
        profissionalSelecionado.uid ||
        profissionalSelecionado.userId ||
        profissionalSelecionado.id;

      const percentualComissaoProf = extrairPercentualComissao(
        profissionalSelecionado,
        50
      );
      const valorComissaoPrevisto = Number(
        ((valorTotalServicos * percentualComissaoProf) / 100).toFixed(2)
      );

      await addDoc(collection(db, 'agendamentos'), {
        clienteId: usuarioAuth.uid,
        clienteUid: usuarioAuth.uid,
        clienteNome: nomeCliente,
        clienteEmail: usuarioAuth.email || '',
        profissionalId: uidProfReal,
        profissionalUid: uidProfReal,
        profissionalDocId: profissionalSelecionado.id,
        profissionalNome:
          profissionalSelecionado.nome ||
          profissionalSelecionado.email ||
          'Profissional',
        profissionalEmail: profissionalSelecionado.email || '',
        servicoId: servicosSelecionados[0]?.id || null,
        servicosIds: servicosSelecionados.map((item) => item.id),
        servicos: listaServicosDetalhada,
        servicoNome: nomesServicosCombinados || 'Serviço de Esmalteria',
        valor: valorTotalServicos,
        comissaoPercentual: percentualComissaoProf,
        valorComissao: valorComissaoPrevisto,
        data: dataChaveAtual,
        hora: horaSelecionada,
        status: 'confirmado',
        criadoEm: serverTimestamp(),
      });

      setHoraSelecionada('');
      Alert.alert(
        'Agendamento confirmado',
        `Seu horário foi reservado para ${dataChaveAtual} às ${horaSelecionada} com ${
          profissionalSelecionado.nome || 'a profissional'
        }.`
      );
    } catch (erro) {
      console.error('Erro ao salvar agendamento:', erro);
      Alert.alert('Erro', 'Não foi possível concluir o agendamento.');
    } finally {
      setSalvando(false);
    }
  }

  function formatarPreco(valorBruto) {
    const num = parseNumeroMonetario(valorBruto);
    if (!num) return '';
    return `R$ ${num.toFixed(2).replace('.', ',')}`;
  }

  const labelData = dataSelecionada.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const labelMesCalendario = mesCalendario.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  const hojeChave = formatarDataChave(new Date());

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: accent }]}>Agendar Horário</Text>
          <Text style={styles.subtitle}>
            Seg a Sex • 08:00 às 20:00 • Slots de 30 minutos
          </Text>
        </View>

        {carregandoCatalogo ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 30 }} />
        ) : (
          <View style={[styles.card, { backgroundColor: cardBg }]}>
            <Text style={styles.sectionLabel}>1. Escolha a Profissional</Text>
            <TouchableOpacity
              style={styles.selectBox}
              onPress={() => setModalProfissionalAberto(true)}
              activeOpacity={0.85}
            >
              <View style={styles.selectLeft}>
                <Ionicons name="person-outline" size={18} color={accent} />
                <Text numberOfLines={1} style={styles.selectValue}>
                  {profissionalSelecionado
                    ? profissionalSelecionado.nome ||
                      profissionalSelecionado.email ||
                      'Profissional'
                    : 'Selecione uma profissional'}
                </Text>
              </View>
              <Ionicons name="chevron-down" size={20} color="#BDBDBD" />
            </TouchableOpacity>

            <Text style={styles.sectionLabel}>2. Escolha os Serviços (1 ou mais)</Text>
            <TouchableOpacity
              style={styles.selectBox}
              onPress={() => setModalServicoAberto(true)}
              activeOpacity={0.85}
            >
              <View style={styles.selectLeft}>
                <Ionicons name="sparkles-outline" size={18} color={accent} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={styles.selectValue}>
                    {servicosSelecionados.length > 0
                      ? nomesServicosCombinados
                      : 'Toque para selecionar um ou mais serviços'}
                  </Text>
                  {servicosSelecionados.length > 0 && (
                    <Text style={[styles.selectSubValue, { color: accent }]}>
                      {servicosSelecionados.length}{' '}
                      {servicosSelecionados.length === 1
                        ? 'serviço selecionado'
                        : 'serviços selecionados'}
                      {valorTotalServicos > 0
                        ? ` • Total: ${formatarPreco(valorTotalServicos)}`
                        : ''}
                    </Text>
                  )}
                </View>
              </View>
              <Ionicons name="chevron-down" size={20} color="#BDBDBD" />
            </TouchableOpacity>

            {servicosSelecionados.length > 0 && (
              <View style={styles.selectedTagsRow}>
                {servicosSelecionados.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.selectedTag, { borderColor: accent }]}
                    onPress={() => alternarServico(item)}
                  >
                    <Text style={styles.selectedTagText}>
                      {item.nome || item.titulo || 'Serviço'}
                    </Text>
                    <Ionicons name="close-circle" size={15} color={accent} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Text style={styles.sectionLabel}>3. Escolha o Mês e o Dia</Text>
            <View style={styles.dateBox}>
              <TouchableOpacity
                style={styles.arrowBtn}
                onPress={() => alterarDia(-1)}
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
                    {labelData}
                  </Text>
                </View>
                <Text style={[styles.dateKeyText, { color: accent }]}>
                  Toque aqui para abrir mês e dia
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.arrowBtn}
                onPress={() => alterarDia(1)}
              >
                <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionLabel}>4. Horários Disponíveis</Text>
            {!diaEstaAberto(dataSelecionada) ? (
              <View style={styles.closedNotice}>
                <Ionicons name="lock-closed-outline" size={22} color="#FF98B9" />
                <Text style={styles.closedText}>
                  Fechado neste dia. Selecione de segunda a sexta (08:00 às 20:00).
                </Text>
              </View>
            ) : (
              <View style={styles.slotsGrid}>
                {slotsDoDia.map((slot) => {
                  const ocupado = horariosOcupados.has(slot);
                  const selecionado = horaSelecionada === slot && !ocupado;

                  return (
                    <TouchableOpacity
                      key={slot}
                      disabled={ocupado}
                      onPress={() => setHoraSelecionada(slot)}
                      style={[
                        styles.slotBtn,
                        ocupado
                          ? styles.slotOcupado
                          : selecionado
                            ? { backgroundColor: accent, borderColor: accent }
                            : styles.slotDisponivel,
                      ]}
                    >
                      <Text
                        style={[
                          styles.slotTime,
                          ocupado
                            ? styles.slotTimeOcupado
                            : selecionado
                              ? styles.slotTimeSelecionado
                              : styles.slotTimeDisponivel,
                        ]}
                      >
                        {slot}
                      </Text>
                      <Text
                        style={[
                          styles.slotSub,
                          ocupado
                            ? styles.slotSubOcupado
                            : selecionado
                              ? styles.slotSubSelecionado
                              : styles.slotSubDisponivel,
                        ]}
                      >
                        {ocupado ? 'Ocupado' : selecionado ? 'Selecionado' : 'Livre'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.confirmBtn,
                { backgroundColor: accent },
                salvando && { opacity: 0.7 },
              ]}
              disabled={salvando}
              onPress={confirmarAgendamento}
            >
              {salvando ? (
                <ActivityIndicator color="#1E201E" />
              ) : (
                <Text style={styles.confirmBtnText}>
                  Confirmar Agendamento {horaSelecionada ? `(${horaSelecionada})` : ''}
                </Text>
              )}
            </TouchableOpacity>
          </View>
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
                Escolha a Profissional
              </Text>
              <TouchableOpacity onPress={() => setModalProfissionalAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {profissionais.length === 0 ? (
                <Text style={styles.emptyModalText}>
                  Nenhuma profissional cadastrada.
                </Text>
              ) : (
                profissionais.map((prof) => {
                  const ativo = profissionalSelecionado?.id === prof.id;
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
                        setProfissionalSelecionado(prof);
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
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={modalServicoAberto}
        transparent
        animationType="fade"
        onRequestClose={() => setModalServicoAberto(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setModalServicoAberto(false)}
        >
          <Pressable
            style={[styles.modalCard, { backgroundColor: cardBg }]}
            onPress={() => {}}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: accent }]}>
                  Escolha os Serviços
                </Text>
                <Text style={styles.modalSubtitle}>
                  Toque para marcar ou desmarcar vários itens
                </Text>
              </View>
              <TouchableOpacity onPress={() => setModalServicoAberto(false)}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {servicos.length === 0 ? (
                <Text style={styles.emptyModalText}>
                  Nenhum serviço cadastrado.
                </Text>
              ) : (
                servicos.map((serv) => {
                  const ativo = servicosSelecionados.some((s) => s.id === serv.id);
                  const nomeServ = serv.nome || serv.titulo || 'Serviço';
                  const precoTexto = formatarPreco(serv.preco || serv.valor);
                  return (
                    <TouchableOpacity
                      key={serv.id}
                      style={[
                        styles.optionRow,
                        ativo && {
                          borderColor: accent,
                          backgroundColor: 'rgba(255, 152, 185, 0.14)',
                        },
                      ]}
                      onPress={() => alternarServico(serv)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.optionText,
                            ativo && { color: accent, fontWeight: 'bold' },
                          ]}
                        >
                          {nomeServ}
                        </Text>
                        {precoTexto ? (
                          <Text style={styles.optionSubText}>{precoTexto}</Text>
                        ) : null}
                      </View>
                      <Ionicons
                        name={ativo ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={ativo ? accent : '#8E8E93'}
                      />
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Text style={styles.modalTotalText}>
                {servicosSelecionados.length} selecionado(s)
                {valorTotalServicos > 0 ? ` • ${formatarPreco(valorTotalServicos)}` : ''}
              </Text>
              <TouchableOpacity
                style={[styles.modalDoneBtn, { backgroundColor: accent }]}
                onPress={() => setModalServicoAberto(false)}
              >
                <Text style={styles.modalDoneText}>Concluir</Text>
              </TouchableOpacity>
            </View>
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
                const passado = chaveCell < hojeChave;
                const desabilitado = !aberto || passado;

                return (
                  <TouchableOpacity
                    key={chaveCell}
                    disabled={desabilitado}
                    onPress={() => {
                      setDataSelecionada(dataCell);
                      setModalCalendarioAberto(false);
                    }}
                    style={[
                      styles.calDayCell,
                      styles.calDayBtn,
                      desabilitado && styles.calDayDisabled,
                      selecionado && { backgroundColor: accent },
                    ]}
                  >
                    <Text
                      style={[
                        styles.calDayText,
                        desabilitado && styles.calDayTextDisabled,
                        selecionado && styles.calDayTextSelected,
                      ]}
                    >
                      {dataCell.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.calLegend}>
              Sábados, domingos e datas passadas ficam indisponíveis.
            </Text>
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
  header: {
    marginBottom: 16,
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
  card: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  sectionLabel: {
    color: '#D8D8D8',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 8,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#383B38',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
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
  },
  selectSubValue: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  selectedTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
    marginBottom: 4,
  },
  selectedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 152, 185, 0.14)',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  selectedTagText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1E201E',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 8,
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
    marginBottom: 12,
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
    marginBottom: 16,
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
  slotTimeSelecionado: {
    color: '#1E201E',
  },
  slotSubSelecionado: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  confirmBtn: {
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  confirmBtnText: {
    color: '#1E201E',
    fontSize: 15,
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
  modalSubtitle: {
    color: '#A8A8A8',
    fontSize: 12,
    marginTop: 2,
  },
  modalList: {
    maxHeight: 310,
  },
  emptyModalText: {
    color: '#A0A0A0',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 16,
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
  optionSubText: {
    color: '#B8B8B8',
    fontSize: 12,
    marginTop: 2,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    gap: 10,
  },
  modalTotalText: {
    color: '#E0E0E0',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  modalDoneBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  modalDoneText: {
    color: '#1E201E',
    fontSize: 13,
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
    opacity: 0.32,
  },
  calDayText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  calDayTextDisabled: {
    color: '#7A7A7A',
  },
  calDayTextSelected: {
    color: '#1E201E',
    fontWeight: 'bold',
  },
  calLegend: {
    color: '#9E9E9E',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 12,
  },
});