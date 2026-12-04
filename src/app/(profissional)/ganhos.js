import { Ionicons } from '@expo/vector-icons';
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
import {
  agendamentoEstaConcluido,
  agendamentoOcupaHorario,
  extrairPercentualComissao,
  extrairValorServico,
  formatarMesChave,
  normalizarTexto,
  observarAgendamentosProfissional,
  parseDataChave,
} from '../../utils/agendaLirium';

export default function ProfissionalGanhosScreen() {
  const { tema } = useAcessibilidade();

  const bgDark = tema?.bgDark || '#1E201E';
  const cardBg = tema?.cardBg || '#2B2E2B';
  const accent = tema?.accent || '#FF98B9';

  const [usuarioAuth, setUsuarioAuth] = useState(() => auth.currentUser);
  const [perfilProfissional, setPerfilProfissional] = useState(null);
  const [agendamentos, setAgendamentos] = useState([]);
  const [periodoFiltro, setPeriodoFiltro] = useState('mes');
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setUsuarioAuth(user);
      if (!user) {
        setPerfilProfissional(null);
        setAgendamentos([]);
        setCarregando(false);
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!usuarioAuth) return;

    const unsubUsuarios = onSnapshot(query(collection(db, 'usuarios')), (snapshot) => {
      const emailAuth = normalizarTexto(usuarioAuth.email);
      const encontrado = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .find(
          (u) =>
            u.id === usuarioAuth.uid ||
            u.uid === usuarioAuth.uid ||
            u.userId === usuarioAuth.uid ||
            (emailAuth && normalizarTexto(u.email) === emailAuth)
        );
      setPerfilProfissional(encontrado || null);
    });

    return () => unsubUsuarios();
  }, [usuarioAuth]);

  const referenciaProfissional = useMemo(() => {
    if (!usuarioAuth) return null;
    const ids = [
      usuarioAuth.uid,
      perfilProfissional?.id,
      perfilProfissional?.uid,
      perfilProfissional?.userId,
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
        setAgendamentos(lista);
        setCarregando(false);
      },
      (erro) => {
        console.error('Erro ao carregar comissões:', erro);
        setCarregando(false);
      }
    );

    return () => unsub();
  }, [referenciaProfissional]);

  const percentualAtual = useMemo(
    () => extrairPercentualComissao(perfilProfissional, 50),
    [perfilProfissional]
  );

  const mesAtualChave = useMemo(() => formatarMesChave(new Date()), []);

  const agendamentosFiltrados = useMemo(() => {
    if (periodoFiltro === 'mes') {
      return agendamentos.filter((item) =>
        String(item.dataChave || '').startsWith(mesAtualChave)
      );
    }
    return agendamentos;
  }, [agendamentos, periodoFiltro, mesAtualChave]);

  const resumoFinanceiro = useMemo(() => {
    let totalComissaoConcluida = 0;
    let totalBrutoConcluido = 0;
    let totalComissaoPrevista = 0;
    let qtdConcluidos = 0;
    let qtdPendentes = 0;

    agendamentosFiltrados.forEach((item) => {
      if (!agendamentoOcupaHorario(item)) return;

      const valorServico = extrairValorServico(item);
      const percItem =
        item.comissaoPercentual !== undefined && item.comissaoPercentual !== null
          ? Number(item.comissaoPercentual)
          : percentualAtual;

      const valorComissaoItem =
        agendamentoEstaConcluido(item) && Number(item.valorComissao) > 0
          ? Number(item.valorComissao)
          : Number(((valorServico * percItem) / 100).toFixed(2));

      if (agendamentoEstaConcluido(item)) {
        totalComissaoConcluida += valorComissaoItem;
        totalBrutoConcluido += valorServico;
        qtdConcluidos += 1;
      } else {
        totalComissaoPrevista += valorComissaoItem;
        qtdPendentes += 1;
      }
    });

    return {
      totalComissaoConcluida,
      totalBrutoConcluido,
      totalComissaoPrevista,
      qtdConcluidos,
      qtdPendentes,
    };
  }, [agendamentosFiltrados, percentualAtual]);

  function formatarMoeda(valor) {
    const num = Number(valor) || 0;
    return `R$ ${num.toFixed(2).replace('.', ',')}`;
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
    <SafeAreaView style={[styles.container, { backgroundColor: bgDark }]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: accent }]}>Minhas Comissões</Text>
          <Text style={styles.subtitle}>
            Taxa configurada: {percentualAtual}% por atendimento concluído
          </Text>
        </View>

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

        <View style={[styles.heroCard, { backgroundColor: cardBg, borderColor: accent }]}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroLabel}>Comissão Disponível (Concluídos)</Text>
            <View style={[styles.percentBadge, { backgroundColor: accent }]}>
              <Text style={styles.percentBadgeText}>{percentualAtual}%</Text>
            </View>
          </View>

          <Text style={[styles.heroValue, { color: accent }]}>
            {formatarMoeda(resumoFinanceiro.totalComissaoConcluida)}
          </Text>

          <Text style={styles.heroSub}>
            {resumoFinanceiro.qtdConcluidos} atendimento(s) concluído(s) • Total bruto:{' '}
            {formatarMoeda(resumoFinanceiro.totalBrutoConcluido)}
          </Text>
        </View>

        <View style={styles.miniGrid}>
          <View style={[styles.miniCard, { backgroundColor: cardBg }]}>
            <Ionicons name="time-outline" size={18} color="#FFB74D" />
            <Text style={styles.miniLabel}>Previsto (Agendados)</Text>
            <Text style={styles.miniValue}>
              {formatarMoeda(resumoFinanceiro.totalComissaoPrevista)}
            </Text>
            <Text style={styles.miniHint}>
              {resumoFinanceiro.qtdPendentes} pendente(s)
            </Text>
          </View>

          <View style={[styles.miniCard, { backgroundColor: cardBg }]}>
            <Ionicons name="checkmark-done-outline" size={18} color="#81C784" />
            <Text style={styles.miniLabel}>Percentual Atual</Text>
            <Text style={styles.miniValue}>{percentualAtual}%</Text>
            <Text style={styles.miniHint}>Definido pelo Admin</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Extrato de Atendimentos</Text>

        {carregando ? (
          <ActivityIndicator size="large" color={accent} style={{ marginTop: 24 }} />
        ) : agendamentosFiltrados.filter(agendamentoOcupaHorario).length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: cardBg }]}>
            <Ionicons name="cash-outline" size={34} color="#8E8E93" />
            <Text style={styles.emptyText}>
              Nenhum atendimento encontrado neste período.
            </Text>
          </View>
        ) : (
          agendamentosFiltrados
            .filter(agendamentoOcupaHorario)
            .map((item) => {
              const concluido = agendamentoEstaConcluido(item);
              const valorServico = extrairValorServico(item);
              const percItem =
                item.comissaoPercentual !== undefined && item.comissaoPercentual !== null
                  ? Number(item.comissaoPercentual)
                  : percentualAtual;
              const valorComissaoItem =
                concluido && Number(item.valorComissao) > 0
                  ? Number(item.valorComissao)
                  : Number(((valorServico * percItem) / 100).toFixed(2));

              return (
                <View key={item.id} style={[styles.itemCard, { backgroundColor: cardBg }]}>
                  <View style={styles.itemTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemClient}>
                        {item.clienteNome || 'Cliente'}
                      </Text>
                      <Text style={styles.itemDate}>
                        {formatarDataBR(item.dataChave)} • {item.horaFormatada || '--:--'}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.statusBadge,
                        concluido ? styles.badgeConcluido : styles.badgePendente,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          { color: concluido ? '#81C784' : '#FFB74D' },
                        ]}
                      >
                        {concluido ? 'CONCLUÍDO' : 'AGUARDANDO'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.itemService}>
                    {item.servicoNome || 'Serviço de Esmalteria'}
                  </Text>

                  <View style={styles.itemValuesRow}>
                    <Text style={styles.itemBruto}>
                      Serviço: {formatarMoeda(valorServico)}
                    </Text>
                    <Text style={[styles.itemComissao, { color: accent }]}>
                      Comissão ({percItem}%): {formatarMoeda(valorComissaoItem)}
                    </Text>
                  </View>
                </View>
              );
            })
        )}
      </ScrollView>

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
  heroCard: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    marginBottom: 12,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    color: '#E0E0E0',
    fontSize: 13,
    fontWeight: '600',
  },
  percentBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  percentBadgeText: {
    color: '#1E201E',
    fontSize: 12,
    fontWeight: 'bold',
  },
  heroValue: {
    fontSize: 30,
    fontWeight: 'bold',
    marginTop: 8,
  },
  heroSub: {
    color: '#B0B0B0',
    fontSize: 12,
    marginTop: 6,
  },
  miniGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  miniCard: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  miniLabel: {
    color: '#BDBDBD',
    fontSize: 12,
    marginTop: 6,
  },
  miniValue: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
    marginTop: 4,
  },
  miniHint: {
    color: '#8E8E93',
    fontSize: 11,
    marginTop: 2,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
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
  itemClient: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  itemDate: {
    color: '#A8A8A8',
    fontSize: 12,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeConcluido: {
    backgroundColor: 'rgba(76, 175, 80, 0.18)',
  },
  badgePendente: {
    backgroundColor: 'rgba(255, 183, 77, 0.18)',
  },
  statusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  itemService: {
    color: '#D8D8D8',
    fontSize: 13,
    marginTop: 8,
  },
  itemValuesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.07)',
  },
  itemBruto: {
    color: '#B0B0B0',
    fontSize: 12,
  },
  itemComissao: {
    fontSize: 13,
    fontWeight: 'bold',
  },
});