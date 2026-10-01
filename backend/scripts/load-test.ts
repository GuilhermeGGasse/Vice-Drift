import autocannon from 'autocannon';

async function runLoadTest() {
  const instance = autocannon({
    url: 'http://localhost:3333/chat/conversations',
    connections: 50, // Número de usuários simultâneos
    duration: 30,    // Duração do teste em segundos
    headers: {
      'Authorization': 'Bearer SEU_TOKEN_JWT_VALIDO_AQUI',
      'Content-Type': 'application/json',
    },
  }, (err, result) => {
    if (err) {
      console.error('Erro no teste de carga:', err);
    } else {
      console.log('Resultado do teste:', result);
    }
  });

  autocannon.track(instance, { renderProgressBar: true });
}

runLoadTest();