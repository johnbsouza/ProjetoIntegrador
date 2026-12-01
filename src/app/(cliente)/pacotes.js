import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { db } from '../../config/firebase';
import { useAcessibilidade } from '../../context/AcessibilidadeContext';

function formatarMoeda(valor) {
  return `R$ ${(Number(valor) || 0).toFixed(2).replace('.', ',')}`;
}

export default function PacotesClienteScreen() {
  const router = useRouter();
  const { tema, config } = useAcessibilidade();

  const [pacotes, setPacotes] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'pacotes'),
      (snap) => {
        const lista = [];
        snap.forEach((docSnap) => {
          lista.push({ id: docSnap.id, ...docSnap.data() });
        });
        setPacotes(lista);
        setCarregando(false);
      },
      (error) => {
        console.error('Erro ao carregar pacotes:', error);
        setCarregando(false);
      }
    );

    return () => unsubscribe();
  }, []);

  function abrirPacoteParaAgendar(pacote) {
    router.push({
      pathname: '/(cliente)/agendar',
      params: {
        pacoteId: pacote.id,
        nomePacote: pacote.nome,
        preco: String(pacote.preco || 0),
        frequenciaSemanal: '1_por_semana',
      },
    });
  }

  function renderItem({ item }) {
    const precoFormatado = formatarMoeda(item.preco);
    const regraTexto =
      item.sessoes === 4 || /4\s*sess/i.test(item.nome || '')
        ? '1 sessão por semana (4 semanas)'
        : 'Pacote promocional';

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
          <Text
            style={[
              styles.titulo,
              { color: tema.textPrimary, fontSize: tema.fontSize(16), flex: 1 },
            ]}
          >
            {item.nome}
          </Text>
          <Text
            style={[
              styles.preco,
              { color: tema.accent, fontSize: tema.fontSize(16) },
            ]}
          >
            {precoFormatado}
          </Text>
        </View>

        <Text
          style={[
            styles.regra,
            { color: tema.accent, fontSize: tema.fontSize(12) },
          ]}
        >
          {regraTexto}
        </Text>

        {Boolean(item.descricao) && !config.modoCalmo && (
          <Text
            style={[
              styles.descricao,
              { color: tema.textSecondary, fontSize: tema.fontSize(13) },
            ]}
          >
            {item.descricao}
          </Text>
        )}

        <TouchableOpacity
          hitSlop={tema.hitSlopPadrao}
          accessibilityRole="button"
          accessibilityLabel={`Comprar e agendar ${item.nome}, ${precoFormatado}`}
          onPress={() => abrirPacoteParaAgendar(item)}
          style={[
            styles.btnComprar,
            {
              backgroundColor: tema.accent,
              minHeight: tema.minTouchHeight,
            },
          ]}
        >
          <Ionicons name="calendar-outline" size={18} color={tema.textOnAccent} accessible={false} />
          <Text
            style={[
              styles.btnComprarTexto,
              { color: tema.textOnAccent, fontSize: tema.fontSize(14) },
            ]}
          >
            Comprar e Agendar
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: tema.bgPrimary }]}>
      {!config.modoCalmo && (
        <View style={styles.subHeader}>
          <Text
            style={[
              styles.subHeaderTexto,
              { color: tema.accent, fontSize: tema.fontSize(12) },
            ]}
          >
            Pacotes de 4 sessões equivalem a 1 sessão por semana
          </Text>
        </View>
      )}

      {carregando ? (
        <ActivityIndicator
          size="large"
          color={tema.accent}
          accessibilityLabel="Carregando pacotes"
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={pacotes}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            paddingTop: config.modoCalmo ? 16 : 8,
            paddingBottom: 96 + tema.espacoExtra,
            gap: 14 + tema.espacoExtra,
            flexGrow: 1,
          }}
          ListEmptyComponent={
            <View style={styles.vazioBox}>
              <Ionicons name="gift-outline" size={46} color={tema.textMuted} accessible={false} />
              <Text
                style={[
                  styles.vazioTitulo,
                  { color: tema.textPrimary, fontSize: tema.fontSize(16) },
                ]}
              >
                Nenhum pacote disponível no momento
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
  subHeader: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  subHeaderTexto: {
    fontWeight: '600',
  },
  card: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    gap: 8,
  },
  cardTopo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  titulo: { fontWeight: 'bold' },
  preco: { fontWeight: 'bold' },
  regra: { fontWeight: '600' },
  descricao: { lineHeight: 19 },
  btnComprar: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  btnComprarTexto: { fontWeight: 'bold' },
  vazioBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 60,
  },
  vazioTitulo: { fontWeight: 'bold', textAlign: 'center' },
});