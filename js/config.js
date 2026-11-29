/**
 * COLO DE MÃE — CONFIGURAÇÕES
 * 1. Checkout da Cakto apenas nos 2 botões finais (oferta e encerramento).
 * 2. O site adicionará os parâmetros UTM e sck automaticamente aos links de pagamento.
 * 3. Pixel 1003548796152535: PageView e ViewContent no carregamento inicial.
 *    Quem já recusou não recebe Pixel nas visitas seguintes.
 */
window.COLO_CONFIG = Object.freeze({
  checkoutUrl: 'https://pay.cakto.com.br/h4t8mzb_1358012',
  pixelId: '1003548796152535',
  clarityProjectId: 'zlc7at03cg',
  price: 29.90,
  currency: 'BRL',
  productName: 'Colo de Mãe + 3 Bônus'
});
