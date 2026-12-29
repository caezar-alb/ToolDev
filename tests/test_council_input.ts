import { INVALID_PROJECT_INPUT_MESSAGE, isValidProjectInput } from '../shared/councilInput';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(!isValidProjectInput('Projeto de aplicativo.'), 'Short descriptions must be rejected');
assert(
  !isValidProjectInput('Por favor me ajude com o dever de casa e explique a resposta correta para esta atividade.'),
  'Generic assistant requests must be rejected'
);
assert(
  !isValidProjectInput('Explique quem ganhou o campeonato brasileiro de futebol de 2024 e por qual motivo.'),
  'Generic questions must be rejected'
);
assert(
  isValidProjectInput('Meu projeto é um aplicativo para clínicas reduzirem faltas nas consultas e validar a solução com pacientes.'),
  'A contextualized product idea must be accepted'
);
assert(
  isValidProjectInput('```ts\nexport function total(items: Item[]) { return items.reduce((sum, item) => sum + item.value, 0); }\n```'),
  'A sufficiently long code submission must be accepted'
);
assert(
  INVALID_PROJECT_INPUT_MESSAGE ===
    'O Council avalia exclusivamente projetos, ideias de produtos, sistemas ou códigos. Descreva o objetivo, o problema que resolve ou a estrutura do seu projeto para iniciar a deliberação.',
  'The rejection message must match the requested feedback'
);

console.log('Council input tests passed');
