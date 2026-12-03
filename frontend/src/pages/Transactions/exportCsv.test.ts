import { describe, it, expect } from 'vitest';
import { buildExportFilename, readExportError } from './exportCsv';

describe('buildExportFilename', () => {
  it('inclui ano e mês com dois dígitos no modo mensal', () => {
    expect(buildExportFilename(2026, 3)).toBe('lancamentos-2026-03.csv');
    expect(buildExportFilename(2026, 11)).toBe('lancamentos-2026-11.csv');
  });

  it('usa só o ano no modo anual', () => {
    expect(buildExportFilename(2026)).toBe('lancamentos-2026.csv');
  });
});

describe('readExportError', () => {
  it('lê a mensagem de erro que vem dentro do arquivo', async () => {
    const error = { response: { data: new Blob([JSON.stringify({ error: 'Muitos lançamentos.' })]) } };
    expect(await readExportError(error)).toBe('Muitos lançamentos.');
  });

  it('retorna null quando não há mensagem legível', async () => {
    expect(await readExportError({ response: { data: new Blob(['não é json']) } })).toBeNull();
    expect(await readExportError(new Error('rede'))).toBeNull();
  });
});
