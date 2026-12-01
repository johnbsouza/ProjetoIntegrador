import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

const STATUS_DISPONIVEIS = ['pendente', 'confirmado', 'concluido', 'cancelado'];

function obterCorStatus(status, tema) {
  switch (String(status || 'pendente').toLowerCase()) {
    case 'confirmado':
      return tema.accent;
    case 'concluido':
      return '#4ADE80';
    case 'cancelado':
      return tema.danger;
    default:
      return '#FBBF24';
  }
}

export default function TelaAgendaAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  const [agendamentos, setAgendamentos] = useState([]);
  const [profissionais, setProfissionais] = useState([]);
  const [filtroStatus, setFiltroStatus] = useState('todos');
  const [filtroProfissional, setFiltroProfissional] = useState('todas');
  const [carregando, setCarregando] = useState(true);

  const [modalFiltroAberto, setModalFiltroAberto] = useState(false);
  const [agendamentoSelecionado, setAgendamentoSelecionado] = useState(null);
  const [salvandoProfissional, setSalvandoProfissional] = useState(false);

  useEffect(() => {
    let unsubAgendamentos = null;
    let unsubUsuarios = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubAgendamentos) {
        unsubAgendamentos();
        unsubAgendamentos = null;
      }
      if (unsubUsuarios) {
        unsubUsuarios();
        unsubUsuarios = null;
      }

      if (!user) {
        setAgendamentos([]);
        setProfissionais([]);
        setCarregando(false);
        return;
      }

      setCarregando(true);

      unsubAgendamentos = onSnapshot(
        collection(db, 'agendamentos'),
        (snapshot) => {
          const lista = snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));
          lista.sort((a, b) => {
            const dataA = `${a.data || ''} ${a.horario || ''}`;
            const dataB = `${b.data || ''} ${b.horario || ''}`;
            return dataA.localeCompare(dataB);
          });
          setAgendamentos(lista);
          setCarregando(false);
        },
        (erro) => {
          if (erro.code !== 'permission-denied') {
            console.error('Erro ao buscar agendamentos:', erro);
          }
          setCarregando(false);
        }
      );

      unsubUsuarios = onSnapshot(
        collection(db, 'usuarios'),
        (snapshot) => {
          const listaProf = [];
          snapshot.forEach((docSnap) => {
            const dados = docSnap.data();
            if (dados.nivelAcesso === 'profissional') {
              listaProf.push({
                id: docSnap.id,
                nome: dados.nome || dados.email || 'Profissional',
              });
            }
          });
          listaProf.sort((a, b) => a.nome.localeCompare(b.nome));
          setProfissionais(listaProf);
        },
        (erro) => {
          if (erro.code !== 'permission-denied') {
            console.error('Erro ao buscar profissionais:', erro);
          }
        }
      );
    });

    return () => {
      if (unsubAgendamentos) unsubAgendamentos();
      if (unsubUsuarios) unsubUsuarios();
      unsubAuth();
    };
  }, []);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  async function atualizarStatusAgendamento(itemId, novoStatus) {
    try {
      await updateDoc(doc(db, 'agendamentos', itemId), {
        status: novoStatus,
      });
    } catch (error) {
      console.error('Erro ao atualizar status do agendamento:', error);
      Alert.alert('Erro', 'Não foi possível atualizar o status.');
    }
  }

  async function atribuirProfissional(prof) {
    if (!agendamentoSelecionado) return;
    setSalvandoProfissional(true);
    try {
      await updateDoc(doc(db, 'agendamentos', agendamentoSelecionado.id), {
        idProfissional: prof ? prof.id : null,
        profissionalId: prof ? prof.id : null,
        profissionalNome: prof ? prof.nome : null,
      });
      setAgendamentoSelecionado(null);
    } catch (error) {
      console.error('Erro ao atribuir profissional:', error);
      Alert.alert('Erro', 'Não foi possível vincular a profissional.');
    } finally {
      setSalvandoProfissional(false);
    }
  }

  const nomeProfissionalFiltro = useMemo(() => {
    if (filtroProfissional === 'todas') return 'Todas profissionais';
    if (filtroProfissional === 'sem_definir') return 'Sem definir';
    const encontrada = profissionais.find((p) => p.id === filtroProfissional);
    return encontrada ? encontrada.nome : 'Profissional';
  }, [filtroProfissional, profissionais]);

  const temFiltroAtivo = filtroStatus !== 'todos' || filtroProfissional !== 'todas';

  const agendamentosFiltrados = useMemo(() => {
    return agendamentos.filter((item) => {
      const statusOk =
        filtroStatus === 'todos' ||
        String(item.status || 'pendente').toLowerCase() === filtroStatus;

      const profId = item.idProfissional || item.profissionalId || '';
      const profNome = (item.profissionalNome || '').trim();

      let profOk = true;
      if (filtroProfissional === 'sem_definir') {
        profOk = !profId && !profNome;
      } else if (filtroProfissional !== 'todas') {
        profOk = profId === filtroProfissional || profNome === filtroProfissional;
      }

      return statusOk && profOk;
    });
  }, [agendamentos, filtroStatus, filtroProfissional]);

  const bordaPadrao = config.altoContraste ? tema.accentBorder : tema.borderSubtle;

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
            Agenda da Equipe
          </Text>
          {!config.modoCalmo && (
            <Text style={[styles.subtituloTopo, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
              {agendamentosFiltrados.length}{' '}
              {agendamentosFiltrados.length === 1 ? 'atendimento exibido' : 'atendimentos exibidos'}
            </Text>
          )}
        </View>

        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Abrir filtros da agenda"
          style={[
            styles.filtroTriggerBtn,
            {
              backgroundColor: temFiltroAtivo ? tema.bgElevated : tema.bgSurface,
              borderColor: temFiltroAtivo ? tema.accent : bordaPadrao,
              minHeight: Math.max(40, tema.minTouchHeight),
            },
          ]}
          onPress={() => setModalFiltroAberto(true)}
        >
          <Ionicons
            name="options-outline"
            size={17}
            color={temFiltroAtivo ? tema.accent : tema.textPrimary}
            accessible={false}
          />
          <Text
            style={{
              color: temFiltroAtivo ? tema.accent : tema.textPrimary,
              fontWeight: '700',
              fontSize: tema.fontSize(12),
            }}
          >
            Filtros
          </Text>
          {temFiltroAtivo && <View style={[styles.filtroPonto, { backgroundColor: tema.accent }]} />}
        </TouchableOpacity>
      </View>

      {temFiltroAtivo && (
        <View style={styles.resumoFiltrosRow}>
          <Text numberOfLines={1} style={[styles.resumoFiltrosTxt, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
            Status: <Text style={{ color: tema.accent, fontWeight: '700', textTransform: 'capitalize' }}>{filtroStatus}</Text>
            {'  •  '}
            <Text style={{ color: tema.accent, fontWeight: '700' }}>{nomeProfissionalFiltro}</Text>
          </Text>
          <TouchableOpacity
            hitSlop={tema.hitSlopPadrao}
            accessibilityRole="button"
            onPress={() => {
              setFiltroStatus('todos');
              setFiltroProfissional('todas');
            }}
          >
            <Text style={{ color: tema.accent, fontWeight: '700', fontSize: tema.fontSize(12) }}>
              Limpar
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {carregando ? (
        <ActivityIndicator color={tema.accent} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={agendamentosFiltrados}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.lista,
            { paddingBottom: 88 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
          ]}
          ListEmptyComponent={
            <View style={[styles.vazioBox, { backgroundColor: tema.bgSurface, borderColor: bordaPadrao }]}>
              <Ionicons name="calendar-clear-outline" size={28} color={tema.textMuted} accessible={false} />
              <Text style={[styles.vazioTexto, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
                Nenhum agendamento encontrado para este filtro.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const statusAtual = String(item.status || 'pendente').toLowerCase();
            const corStatus = obterCorStatus(statusAtual, tema);
            const valorNum = Number(item.valor || item.preco || 0);
            const nomeProf = item.profissionalNome || 'Atribuir profissional';
            const temProfissional = Boolean(item.profissionalNome);

            return (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tema.bgSurface,
                    borderColor: bordaPadrao,
                  },
                ]}
              >
                <View style={styles.cardTopo}>
                  <View style={[styles.horarioBox, { backgroundColor: tema.bgElevated, borderColor: bordaPadrao }]}>
                    <Text style={[styles.horarioTxt, { color: tema.accent, fontSize: tema.fontSize(14) }]}>
                      {item.horario || '--:--'}
                    </Text>
                    <Text style={[styles.dataTxt, { color: tema.textSecondary, fontSize: tema.fontSize(11) }]}>
                      {item.data || 'Sem data'}
                    </Text>
                  </View>

                  <View style={styles.infoPrincipal}>
                    <Text
                      numberOfLines={1}
                      style={[styles.cardTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(16) }]}
                    >
                      {item.servicoNome || item.servico || 'Serviço'}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.cardCliente, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}
                    >
                      {item.clienteNome || item.clienteEmail || 'Cliente'}
                    </Text>
                  </View>

                  <View style={styles.valorColuna}>
                    <Text style={[styles.valorTxt, { color: tema.textPrimary, fontSize: tema.fontSize(15) }]}>
                      R$ {valorNum.toFixed(2).replace('.', ',')}
                    </Text>
                    <View style={[styles.statusBadge, { backgroundColor: tema.bgElevated }]}>
                      <View style={[styles.statusDot, { backgroundColor: corStatus }]} />
                      <Text
                        style={{
                          color: corStatus,
                          fontSize: tema.fontSize(11),
                          fontWeight: '700',
                          textTransform: 'capitalize',
                        }}
                      >
                        {statusAtual}
                      </Text>
                    </View>
                  </View>
                </View>

                <TouchableOpacity
                  hitSlop={tema.hitSlopPadrao}
                  accessibilityRole="button"
                  accessibilityLabel={`Profissional: ${nomeProf}. Toque para alterar`}
                  style={[
                    styles.profRowBtn,
                    {
                      backgroundColor: tema.bgElevated,
                      borderColor: temProfissional ? bordaPadrao : tema.accentBorder,
                      minHeight: Math.max(38, tema.minTouchHeight),
                    },
                  ]}
                  onPress={() => setAgendamentoSelecionado(item)}
                >
                  <Ionicons
                    name={temProfissional ? 'sparkles-outline' : 'person-add-outline'}
                    size={15}
                    color={temProfissional ? tema.accent : '#FBBF24'}
                    accessible={false}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.profRowTexto,
                      {
                        color: temProfissional ? tema.textPrimary : '#FBBF24',
                        fontSize: tema.fontSize(12),
                      },
                    ]}
                  >
                    {nomeProf}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={tema.textSecondary} accessible={false} />
                </TouchableOpacity>

                <View style={styles.acoesStatus}>
                  {STATUS_DISPONIVEIS.map((st) => {
                    const selecionado = statusAtual === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        hitSlop={tema.hitSlopPadrao}
                        accessibilityRole="button"
                        accessibilityState={{ selected: selecionado }}
                        style={[
                          styles.statusBtn,
                          {
                            backgroundColor: selecionado ? tema.accent : tema.bgElevated,
                            borderColor: selecionado ? tema.accent : bordaPadrao,
                            minHeight: Math.max(36, tema.minTouchHeight),
                          },
                        ]}
                        onPress={() => atualizarStatusAgendamento(item.id, st)}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            color: selecionado ? tema.textOnAccent : tema.textSecondary,
                            fontSize: tema.fontSize(11),
                            fontWeight: '700',
                            textTransform: 'capitalize',
                          }}
                        >
                          {st}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Pop-up de Filtros */}
      <Modal
        visible={modalFiltroAberto}
        animationType="fade"
        transparent
        accessibilityViewIsModal
        onRequestClose={() => setModalFiltroAberto(false)}
      >
        <View style={styles.modalFundo}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: tema.bgSurface,
                borderColor: bordaPadrao,
              },
            ]}
          >
            <Text style={[styles.modalTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(18) }]}>
              Filtrar Agenda
            </Text>

            <Text style={[styles.grupoFiltroLabel, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
              Status do atendimento
            </Text>
            <View style={styles.opcoesWrap}>
              {['todos', ...STATUS_DISPONIVEIS].map((st) => {
                const ativo = filtroStatus === st;
                return (
                  <TouchableOpacity
                    key={st}
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    style={[
                      styles.opcaoChipModal,
                      {
                        backgroundColor: ativo ? tema.accent : tema.bgElevated,
                        borderColor: ativo ? tema.accent : bordaPadrao,
                        minHeight: Math.max(38, tema.minTouchHeight),
                      },
                    ]}
                    onPress={() => setFiltroStatus(st)}
                  >
                    <Text
                      style={{
                        color: ativo ? tema.textOnAccent : tema.textPrimary,
                        fontWeight: '700',
                        fontSize: tema.fontSize(12),
                        textTransform: 'capitalize',
                      }}
                    >
                      {st}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.grupoFiltroLabel, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
              Profissional
            </Text>
            <ScrollView style={{ maxHeight: 210 }} showsVerticalScrollIndicator={false}>
              {[
                { id: 'todas', label: 'Todas profissionais' },
                { id: 'sem_definir', label: 'Sem definir' },
                ...profissionais.map((p) => ({ id: p.id, label: p.nome })),
              ].map((opcao) => {
                const ativo = filtroProfissional === opcao.id;
                return (
                  <TouchableOpacity
                    key={opcao.id}
                    hitSlop={tema.hitSlopPadrao}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativo }}
                    style={[
                      styles.opcaoProfBtn,
                      {
                        backgroundColor: ativo ? tema.bgElevated : tema.bgPrimary,
                        borderColor: ativo ? tema.accent : bordaPadrao,
                      },
                    ]}
                    onPress={() => setFiltroProfissional(opcao.id)}
                  >
                    <Text
                      style={{
                        color: ativo ? tema.accent : tema.textPrimary,
                        fontWeight: ativo ? '700' : '600',
                        fontSize: tema.fontSize(14),
                      }}
                    >
                      {opcao.label}
                    </Text>
                    {ativo && (
                      <Ionicons name="checkmark-circle" size={18} color={tema.accent} accessible={false} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.modalAcoesRow}>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.btnSecundarioModal,
                  { backgroundColor: tema.bgElevated, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={() => {
                  setFiltroStatus('todos');
                  setFiltroProfissional('todas');
                }}
              >
                <Text style={{ color: tema.textSecondary, fontWeight: '700', fontSize: tema.fontSize(13) }}>
                  Resetar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                style={[
                  styles.btnPrimarioModal,
                  { backgroundColor: tema.accent, minHeight: Math.max(44, tema.minTouchHeight) },
                ]}
                onPress={() => setModalFiltroAberto(false)}
              >
                <Text style={{ color: tema.textOnAccent, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                  Aplicar
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Pop-up de Atribuir Profissional */}
      <Modal
        visible={Boolean(agendamentoSelecionado)}
        animationType="fade"
        transparent
        accessibilityViewIsModal
        onRequestClose={() => setAgendamentoSelecionado(null)}
      >
        <View style={styles.modalFundo}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: tema.bgSurface,
                borderColor: bordaPadrao,
              },
            ]}
          >
            <Text style={[styles.modalTitulo, { color: tema.textPrimary, fontSize: tema.fontSize(17) }]}>
              Selecionar Profissional
            </Text>
            {agendamentoSelecionado && (
              <Text style={[styles.modalSub, { color: tema.textSecondary, fontSize: tema.fontSize(12) }]}>
                {agendamentoSelecionado.servicoNome || agendamentoSelecionado.servico || 'Serviço'} •{' '}
                {agendamentoSelecionado.horario || '--:--'}
              </Text>
            )}

            {salvandoProfissional ? (
              <ActivityIndicator color={tema.accent} style={{ marginVertical: 20 }} />
            ) : (
              <ScrollView style={{ maxHeight: 260 }} showsVerticalScrollIndicator={false}>
                <TouchableOpacity
                  hitSlop={tema.hitSlopPadrao}
                  accessibilityRole="button"
                  style={[
                    styles.opcaoProfBtn,
                    { backgroundColor: tema.bgElevated, borderColor: bordaPadrao },
                  ]}
                  onPress={() => atribuirProfissional(null)}
                >
                  <Text style={{ color: tema.textSecondary, fontWeight: '600', fontSize: tema.fontSize(14) }}>
                    Deixar sem definir
                  </Text>
                </TouchableOpacity>

                {profissionais.map((prof) => {
                  const atual =
                    agendamentoSelecionado?.idProfissional === prof.id ||
                    agendamentoSelecionado?.profissionalId === prof.id ||
                    agendamentoSelecionado?.profissionalNome === prof.nome;

                  return (
                    <TouchableOpacity
                      key={prof.id}
                      hitSlop={tema.hitSlopPadrao}
                      accessibilityRole="button"
                      style={[
                        styles.opcaoProfBtn,
                        {
                          backgroundColor: atual ? tema.bgElevated : tema.bgPrimary,
                          borderColor: atual ? tema.accent : bordaPadrao,
                        },
                      ]}
                      onPress={() => atribuirProfissional(prof)}
                    >
                      <Text
                        style={{
                          color: atual ? tema.accent : tema.textPrimary,
                          fontWeight: '700',
                          fontSize: tema.fontSize(14),
                        }}
                      >
                        {prof.nome}
                      </Text>
                      {atual && (
                        <Ionicons name="checkmark-circle" size={18} color={tema.accent} accessible={false} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <TouchableOpacity
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              style={[
                styles.fecharModalBtn,
                { backgroundColor: tema.bgElevated, minHeight: Math.max(44, tema.minTouchHeight) },
              ]}
              onPress={() => setAgendamentoSelecionado(null)}
            >
              <Text style={{ color: tema.textPrimary, fontWeight: '700', fontSize: tema.fontSize(14) }}>
                Fechar
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 18 },
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 10 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  headerTextos: { flex: 1, marginLeft: 10 },
  tituloTopo: { fontWeight: 'bold', letterSpacing: 0.3 },
  subtituloTopo: { marginTop: 2 },
  filtroTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  filtroPonto: { width: 7, height: 7, borderRadius: 4 },
  resumoFiltrosRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  resumoFiltrosTxt: { flex: 1 },
  lista: {},
  vazioBox: {
    padding: 28,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
  },
  vazioTexto: { textAlign: 'center' },
  card: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
  },
  cardTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  horarioBox: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    minWidth: 64,
  },
  horarioTxt: { fontWeight: 'bold' },
  dataTxt: { marginTop: 2 },
  infoPrincipal: { flex: 1 },
  cardTitulo: { fontWeight: '700' },
  cardCliente: { marginTop: 3 },
  valorColuna: { alignItems: 'flex-end', gap: 4 },
  valorTxt: { fontWeight: '700' },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  profRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  profRowTexto: { flex: 1, fontWeight: '600' },
  acoesStatus: {
    flexDirection: 'row',
    gap: 6,
  },
  statusBtn: {
    flex: 1,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
  },
  modalTitulo: { fontWeight: 'bold', textAlign: 'center' },
  modalSub: { textAlign: 'center', marginTop: 4, marginBottom: 14 },
  grupoFiltroLabel: { fontWeight: '700', marginTop: 10, marginBottom: 8 },
  opcoesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcaoChipModal: {
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opcaoProfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  modalAcoesRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  btnSecundarioModal: {
    flex: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimarioModal: {
    flex: 2,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fecharModalBtn: {
    marginTop: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});