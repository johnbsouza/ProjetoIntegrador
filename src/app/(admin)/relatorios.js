import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function TelaRelatoriosAdmin() {
  const navigation = useNavigation();
  const { tema, config } = useAcessibilidade();

  const [agendamentos, setAgendamentos] = useState([]);
  const [caixa, setCaixa] = useState([]);
  const [despesas, setDespesas] = useState([]);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'agendamentos'), (s) =>
      setAgendamentos(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u2 = onSnapshot(collection(db, 'caixa'), (s) =>
      setCaixa(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u3 = onSnapshot(collection(db, 'despesas'), (s) =>
      setDespesas(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );

    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  function abrirMenuLateral() {
    if (typeof navigation.openDrawer === 'function') {
      navigation.openDrawer();
    } else if (typeof navigation.dispatch === 'function') {
      navigation.dispatch({ type: 'OPEN_DRAWER' });
    }
  }

  const resumo = useMemo(() => {
    const concluidos = agendamentos.filter(
      (a) => String(a.status || '').toLowerCase() === 'concluido'
    ).length;
    const cancelados = agendamentos.filter(
      (a) => String(a.status || '').toLowerCase() === 'cancelado'
    ).length;
    const entradas = caixa
      .filter((c) => c.tipo !== 'saida')
      .reduce((acc, c) => acc + Number(c.valor || 0), 0);
    const saidas = caixa
      .filter((c) => c.tipo === 'saida')
      .reduce((acc, c) => acc + Number(c.valor || 0), 0);
    const totalDespesas = despesas.reduce((acc, d) => acc + Number(d.valor || 0), 0);

    return {
      totalAgendamentos: agendamentos.length,
      concluidos,
      cancelados,
      entradas,
      saidas,
      totalDespesas,
      resultadoFinal: entradas - saidas - totalDespesas,
    };
  }, [agendamentos, caixa, despesas]);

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
        <Text
          accessibilityRole="header"
          style={[styles.tituloTopo, { color: tema.textPrimary, fontSize: tema.fontSize(20) }]}
        >
          Relatórios
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 88 + tema.espacoExtra, gap: 12 + tema.espacoExtra },
        ]}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: tema.bgSurface,
              borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.cardTitulo, { color: tema.accent, fontSize: tema.fontSize(16) }]}>
            Resumo Financeiro
          </Text>
          <Text style={[styles.linha, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}>
            Entradas no caixa: R$ {resumo.entradas.toFixed(2).replace('.', ',')}
          </Text>
          <Text style={[styles.linha, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
            Saídas no caixa: R$ {resumo.saidas.toFixed(2).replace('.', ',')}
          </Text>
          <Text style={[styles.linha, { color: tema.danger, fontSize: tema.fontSize(14) }]}>
            Total de despesas: R$ {resumo.totalDespesas.toFixed(2).replace('.', ',')}
          </Text>
          <Text
            style={[
              styles.destaque,
              {
                color: resumo.resultadoFinal >= 0 ? tema.accent : tema.danger,
                fontSize: tema.fontSize(17),
              },
            ]}
          >
            Resultado final: R$ {resumo.resultadoFinal.toFixed(2).replace('.', ',')}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: tema.bgSurface,
              borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.cardTitulo, { color: tema.accent, fontSize: tema.fontSize(16) }]}>
            Resumo de Atendimentos
          </Text>
          <Text style={[styles.linha, { color: tema.textPrimary, fontSize: tema.fontSize(14) }]}>
            Total de agendamentos: {resumo.totalAgendamentos}
          </Text>
          <Text style={[styles.linha, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
            Concluídos: {resumo.concluidos}
          </Text>
          <Text style={[styles.linha, { color: tema.textSecondary, fontSize: tema.fontSize(14) }]}>
            Cancelados: {resumo.cancelados}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', marginVertical: 15 },
  menuButton: { justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  tituloTopo: { fontWeight: 'bold', marginLeft: 12, letterSpacing: 0.4 },
  content: { paddingTop: 4 },
  card: { padding: 18, borderRadius: 16, borderWidth: 1 },
  cardTitulo: { fontWeight: 'bold', marginBottom: 10 },
  linha: { marginBottom: 6 },
  destaque: { fontWeight: 'bold', marginTop: 8 },
});