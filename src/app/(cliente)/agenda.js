import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { auth, db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

function formatarMoeda(valor) {
  return `R$ ${(Number(valor) || 0).toFixed(2).replace('.', ',')}`;
}

function obterDataChave(item) {
  const dataIso = item.data || item.dataAgendamento || '';
  const horario = item.horario || '00:00';
  return `${dataIso}T${horario}`;
}

function normalizarStatus(status) {
  const s = String(status || 'confirmado').trim().toLowerCase();
  if (s === 'cancelado') return 'cancelado';
  if (s === 'concluido' || s === 'concluído') return 'concluido';
  return 'confirmado';
}

export default function AgendaClienteScreen() {
  const router = useRouter();
  const { tema, config } = useAcessibilidade();
  const usuarioAtual = auth.currentUser;

  const [agendamentos, setAgendamentos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [filtro, setFiltro] = useState('todos');

  useEffect(() => {
    if (!usuarioAtual?.uid) {
      setAgendamentos([]);
      setCarregando(false);
      return;
    }

    setCarregando(true);
    const docsMap = new Map();

    function atualizarLista() {
      const lista = Array.from(docsMap.values()).filter((item) => {
        const cliId = item.clienteId || item.idCliente || '';
        return cliId === usuarioAtual.uid;
      });
      lista.sort((a, b) => obterDataChave(b).localeCompare(obterDataChave(a)));
      setAgendamentos(lista);
      setCarregando(false);
    }

    const qClienteId = query(
      collection(db, 'agendamentos'),
      where('clienteId', '==', usuarioAtual.uid)
    );
    const qIdCliente = query(
      collection(db, 'agendamentos'),
      where('idCliente', '==', usuarioAtual.uid)
    );

    const unsub1 = onSnapshot(
      qClienteId,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            docsMap.delete(change.doc.id);
          } else {
            docsMap.set(change.doc.id, { id: change.doc.id, ...change.doc.data() });
          }
        });
        atualizarLista();
      },
      (error) => {
        console.error('Erro ao carregar agenda do cliente:', error);
        setCarregando(false);
      }
    );

    const unsub2 = onSnapshot(
      qIdCliente,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            if (!snap.docs.some((d) => d.id === change.doc.id)) {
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
      unsub1();
      unsub2();
    };
  }, [usuarioAtual?.uid]);

  const listaFiltrada = useMemo(() => {
    if (filtro === 'todos') return agendamentos;
    return agendamentos.filter((item) => normalizarStatus(item.status) === filtro);
  }, [agendamentos, filtro]);

  function confirmarCancelamento(item) {
    Alert.alert(
      'Cancelar Agendamento',
      `Deseja cancelar "${item.servicoNome || item.nomeServico || 'este serviço'}"?`,
      [
        { text: 'Voltar', style: 'cancel' },
        {
          text: 'Cancelar horário',
          style: 'destructive',
          onPress: async () => {
            try {
              await updateDoc(doc(db, 'agendamentos', item.id), {
                status: 'cancelado',
              });
            } catch (error) {
              console.error('Erro ao cancelar agendamento:', error);
              Alert.alert('Erro', 'Não foi possível cancelar o agendamento.');
            }
          },
        },
      ]
    );
  }

  function renderItem({ item }) {
    const status = normalizarStatus(item.status);
    const corStatus =
      status === 'cancelado'
        ? tema.danger
        : status === 'concluido'
          ? tema.success
          : tema.accent;
    const labelStatus =
      status === 'cancelado'
        ? 'Cancelado'
        : status === 'concluido'
          ? 'Concluído'
          : 'Confirmado';

    const dataExibicao =
      item.dataFormatada || item.data || item.dataAgendamento || 'Data a confirmar';
    const horarioExibicao = item.horario || '--:--';
    const servicoExibicao = item.servicoNome || item.nomeServico || 'Serviço';
    const profExibicao = item.profissionalNome || item.nomeProfissional || 'A definir';

    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: tema.bgSurface,
            borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
          },
        ]}
      >
        <View style={styles.cardTopo}>
          <View style={styles.dataRow}>
            <Ionicons name="calendar-outline" size={16} color={tema.accent} accessible={false} />
            <Text
              style={[
                styles.dataTexto,
                { color: tema.accent, fontSize: tema.fontSize(13) },
              ]}
            >
              {dataExibicao} • {horarioExibicao}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              {
                borderColor: corStatus,
                backgroundColor: tema.bgElevated,
              },
            ]}
          >
            <Text
              style={[
                styles.statusTexto,
                { color: corStatus, fontSize: tema.fontSize(11) },
              ]}
            >
              {labelStatus}
            </Text>
          </View>
        </View>

        <Text
          style={[
            styles.servicoTitulo,
            { color: tema.textPrimary, fontSize: tema.fontSize(16) },
          ]}
        >
          {servicoExibicao}
        </Text>

        <View style={styles.profRow}>
          <Ionicons name="person-outline" size={15} color={tema.textSecondary} accessible={false} />
          <Text
            style={[
              styles.profTexto,
              { color: tema.textSecondary, fontSize: tema.fontSize(13) },
            ]}
          >
            Profissional: {profExibicao}
          </Text>
        </View>

        <View style={[styles.rodape, { borderTopColor: tema.borderSubtle }]}>
          <Text
            style={[
              styles.precoTexto,
              { color: tema.textPrimary, fontSize: tema.fontSize(15) },
            ]}
          >
            {formatarMoeda(item.preco)}
          </Text>

          {status === 'confirmado' && (
            <TouchableOpacity
              hitSlop={tema.hitSlopPadrao}
              accessibilityRole="button"
              accessibilityLabel={`Cancelar agendamento de ${servicoExibicao}`}
              onPress={() => confirmarCancelamento(item)}
              style={[
                styles.btnCancelar,
                {
                  borderColor: tema.danger,
                  minHeight: tema.minTouchHeight,
                },
              ]}
            >
              <Text
                style={[
                  styles.btnCancelarTexto,
                  { color: tema.danger, fontSize: tema.fontSize(12) },
                ]}
              >
                Cancelar
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      <View style={styles.topoArea}>
        <View style={[styles.filtrosRow, { gap: 8 + tema.espacoExtra }]}>
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'confirmado', label: 'Confirmado' },
            { id: 'cancelado', label: 'Cancelado' },
          ].map((opcao) => {
            const ativo = filtro === opcao.id;
            return (
              <TouchableOpacity
                key={opcao.id}
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                accessibilityLabel={`Filtrar por ${opcao.label}`}
                accessibilityState={{ selected: ativo }}
                onPress={() => setFiltro(opcao.id)}
                style={[
                  styles.filtroChip,
                  {
                    backgroundColor: ativo ? tema.accent : tema.bgSurface,
                    borderColor: ativo
                      ? tema.accent
                      : config.altoContraste
                        ? tema.accentBorder
                        : tema.borderSubtle,
                    minHeight: tema.minTouchHeight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filtroTexto,
                    {
                      color: ativo ? tema.textOnAccent : tema.textPrimary,
                      fontSize: tema.fontSize(13),
                    },
                  ]}
                >
                  {opcao.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel="Novo agendamento"
          onPress={() => router.push('/(cliente)/explorar')}
          style={[
            styles.btnNovo,
            {
              backgroundColor: tema.accent,
              minHeight: tema.minTouchHeight,
            },
          ]}
        >
          <Ionicons name="add" size={20} color={tema.textOnAccent} accessible={false} />
          <Text
            style={[
              styles.btnNovoTexto,
              { color: tema.textOnAccent, fontSize: tema.fontSize(13) },
            ]}
          >
            Novo Agendamento
          </Text>
        </TouchableOpacity>
      </View>

      {carregando ? (
        <ActivityIndicator
          size="large"
          color={tema.accent}
          accessibilityLabel="Carregando agendamentos"
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={listaFiltrada}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            paddingTop: 8,
            paddingBottom: 96 + tema.espacoExtra,
            gap: 12 + tema.espacoExtra,
            flexGrow: 1,
          }}
          ListEmptyComponent={
            <View style={styles.vazioBox}>
              <Ionicons name="calendar-outline" size={46} color={tema.textMuted} accessible={false} />
              <Text
                style={[
                  styles.vazioTitulo,
                  { color: tema.textPrimary, fontSize: tema.fontSize(16) },
                ]}
              >
                Nenhum agendamento encontrado
              </Text>
              <Text
                style={[
                  styles.vazioSub,
                  { color: tema.textSecondary, fontSize: tema.fontSize(13) },
                ]}
              >
                Toque em Novo Agendamento para escolher seus serviços.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topoArea: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 10,
  },
  filtrosRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filtroChip: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  filtroTexto: {
    fontWeight: 'bold',
  },
  btnNovo: {
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
  },
  btnNovoTexto: {
    fontWeight: 'bold',
  },
  card: {
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    gap: 8,
  },
  cardTopo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  dataTexto: {
    fontWeight: 'bold',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusTexto: {
    fontWeight: 'bold',
  },
  servicoTitulo: {
    fontWeight: 'bold',
  },
  profRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  profTexto: {},
  rodape: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
  },
  precoTexto: {
    fontWeight: 'bold',
  },
  btnCancelar: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnCancelarTexto: {
    fontWeight: 'bold',
  },
  vazioBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 60,
    gap: 8,
  },
  vazioTitulo: { fontWeight: 'bold', textAlign: 'center' },
  vazioSub: { textAlign: 'center', lineHeight: 19 },
});