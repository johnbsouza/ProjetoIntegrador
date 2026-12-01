import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

export default function AgendaProfissional() {
  const { tema, config } = useAcessibilidade();

  const agendamentosHoje = [
    { id: '1', hora: '10:00', cliente: 'Mariana Costa', servico: 'Mão + Pé', status: 'pendente' },
    { id: '2', hora: '14:30', cliente: 'Ana Silva', servico: 'Esmaltação em Gel', status: 'confirmado' },
    { id: '3', hora: '16:00', cliente: 'Beatriz Lima', servico: 'Sobrancelha com Henna', status: 'concluido' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: 96 + tema.espacoExtra },
        ]}
      >
        <Text
          accessibilityRole="header"
          style={[
            styles.dataHoje,
            {
              color: tema.textPrimary,
              fontSize: tema.fontSize(18),
              marginBottom: 16 + tema.espacoExtra,
            },
          ]}
        >
          Hoje, 23 de Outubro
        </Text>

        {agendamentosHoje.map((item) => {
          const concluido = item.status === 'concluido';
          return (
            <View
              key={item.id}
              style={[
                styles.card,
                {
                  backgroundColor: tema.bgSurface,
                  borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                  marginBottom: 12 + tema.espacoExtra,
                  opacity: concluido && !config.altoContraste ? 0.65 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.horaBox,
                  {
                    backgroundColor: tema.bgElevated,
                    borderColor: config.altoContraste ? tema.accentBorder : tema.borderSubtle,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.horaTexto,
                    { color: tema.accent, fontSize: tema.fontSize(15) },
                  ]}
                >
                  {item.hora}
                </Text>
              </View>
              <View style={styles.infoBox}>
                <Text
                  style={[
                    styles.clienteTexto,
                    { color: tema.textPrimary, fontSize: tema.fontSize(16) },
                  ]}
                >
                  {item.cliente}
                </Text>
                <Text
                  style={[
                    styles.servicoTexto,
                    { color: tema.textSecondary, fontSize: tema.fontSize(13) },
                  ]}
                >
                  {item.servico}
                </Text>
              </View>
              <TouchableOpacity
                hitSlop={tema.hitSlopPadrao}
                accessibilityRole="button"
                accessibilityLabel={`Atendimento de ${item.cliente} às ${item.hora}, ${item.servico}, status ${item.status}`}
                style={[
                  styles.btnAcao,
                  {
                    minWidth: tema.minTouchHeight,
                    minHeight: tema.minTouchHeight,
                    justifyContent: 'center',
                    alignItems: 'center',
                  },
                ]}
              >
                <Ionicons
                  name={concluido ? 'checkmark-done-circle' : 'time-outline'}
                  size={26}
                  color={concluido ? tema.success : tema.accent}
                  accessible={false}
                />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16 },
  scroll: { paddingTop: 16 },
  dataHoje: { fontWeight: 'bold' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
  },
  horaBox: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginRight: 14,
  },
  horaTexto: { fontWeight: 'bold' },
  infoBox: { flex: 1 },
  clienteTexto: { fontWeight: 'bold' },
  servicoTexto: { marginTop: 3 },
  btnAcao: { padding: 5 },
});