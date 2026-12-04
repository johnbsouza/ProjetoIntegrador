const MP_ACCESS_TOKEN = process.env.EXPO_PUBLIC_MP_ACCESS_TOKEN || '';
const CHAVE_PIX_SALAO = process.env.EXPO_PUBLIC_CHAVE_PIX || 'lirium.esmalteria@pix.com.br';

function montarCampoEMV(id, valor) {
  const texto = String(valor);
  const tamanho = String(texto.length).padStart(2, '0');
  return `${id}${tamanho}${texto}`;
}

function calcularCRC16(payload) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function gerarPayloadPix({ valor, identificador = 'LIRIUMAPP' }) {
  const valorFormatado = Number(valor || 0).toFixed(2);
  const gui = montarCampoEMV('00', 'br.gov.bcb.pix');
  const chave = montarCampoEMV('01', CHAVE_PIX_SALAO);
  const merchantAccount = montarCampoEMV('26', `${gui}${chave}`);
  const txid = montarCampoEMV(
    '05',
    identificador.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20) || 'LIRIUM'
  );
  const additionalData = montarCampoEMV('62', txid);

  const semCrc = [
    montarCampoEMV('00', '01'),
    merchantAccount,
    montarCampoEMV('52', '0000'),
    montarCampoEMV('53', '986'),
    montarCampoEMV('54', valorFormatado),
    montarCampoEMV('58', 'BR'),
    montarCampoEMV('59', 'LIRIUM ESMALTERIA'),
    montarCampoEMV('60', 'SAO PAULO'),
    additionalData,
    '6304',
  ].join('');

  const crc = calcularCRC16(semCrc);
  return `${semCrc}${crc}`;
}

export async function criarPreferenciaMercadoPago({
  agendamentoId,
  servicoNome,
  valor,
  clienteEmail,
  clienteNome,
}) {
  const codigoPix = gerarPayloadPix({
    valor,
    identificador: agendamentoId || 'LIRIUM',
  });

  if (!MP_ACCESS_TOKEN) {
    return {
      modoSimulado: true,
      checkoutUrl: null,
      preferenceId: `SIM-${Date.now()}`,
      codigoPix,
      qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(codigoPix)}`,
    };
  }

  const resposta = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: [
        {
          id: String(agendamentoId || 'servico-lirium'),
          title: servicoNome || 'Atendimento Lirium Esmalteria',
          quantity: 1,
          currency_id: 'BRL',
          unit_price: Number(valor) || 0,
        },
      ],
      payer: {
        name: clienteNome || 'Cliente Lirium',
        email: clienteEmail || 'cliente@liriumesmalteria.com.br',
      },
      external_reference: String(agendamentoId || ''),
      payment_methods: {
        installments: 6,
      },
      statement_descriptor: 'LIRIUM ESMALTERIA',
    }),
  });

  const dados = await resposta.json();

  if (!resposta.ok || !dados?.init_point) {
    throw new Error(dados?.message || 'Não foi possível gerar o link de pagamento.');
  }

  return {
    modoSimulado: false,
    checkoutUrl: dados.init_point,
    preferenceId: dados.id,
    codigoPix,
    qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(codigoPix)}`,
  };
}