import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import { buildExportFilename, downloadTransactionsCsv, readExportError } from './exportCsv';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useTheme,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Pagination,
  TextField,
  InputAdornment,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRoundedIcon from '@mui/icons-material/TrendingDownRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import { TransactionModal } from './components/TransactionModal';
import type { NewTransactionData } from './components/TransactionModal';
import { api } from '../../services/api';
import { useNotification } from '../../contexts/NotificationContext';
import { useUndoableDelete } from '../../hooks/useUndoableDelete';
import { usePeriod } from '../../contexts/PeriodContext';
import { EmptyState } from '../../components/EmptyState';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TableSkeleton } from '../../components/TableSkeleton';
import { getCategoryIconComponent } from '../../constants/categoryIcons';
import { useCategories } from '../../hooks/useCategories';
import { buildBudgetAlertMessage, type BudgetAlert } from '../../utils/budgetAlert';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHOD_ICONS, type PaymentMethod } from '../../constants/paymentMethods';

interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  category: { name: string; color: string; icon: string } | null;
  categoryId: string | null;
  date: string;
  installmentNumber: number | null;
  recurrence: { kind: 'INSTALLMENT' | 'SUBSCRIPTION'; installmentTotal: number | null } | null;
  paymentMethod: PaymentMethod | null;
}

interface SummaryResponse {
  totalIncome: number;
  totalExpense: number;
  balance: number;
}

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;

// Débito e Pix são tratados como um filtro só (ambos saem na hora da conta
// corrente, sem fatura) — o backend aceita lista separada por vírgula.
const PAYMENT_METHOD_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: 'DEBIT_CARD,PIX', label: 'Débito/Pix' },
  { value: 'CREDIT_CARD', label: PAYMENT_METHOD_LABELS.CREDIT_CARD },
  { value: 'CASH', label: PAYMENT_METHOD_LABELS.CASH },
];

export const Transactions: React.FC = () => {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const { data: categories = [] } = useCategories();
  const [page, setPage] = useState(1);

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);

  const { notify } = useNotification();

  const undoableDelete = useUndoableDelete();
  const { month, year, viewMode } = usePeriod();

  // Em modo mensal filtra pelo mês corrente; em modo anual usa o ano inteiro.
  const periodParams = viewMode === 'monthly' ? { month, year } : { year };

  // Mesmos filtros usados tanto na listagem quanto no resumo abaixo — o
  // resumo deve refletir exatamente o que está filtrado na tabela.
  const filterParams = {
    ...periodParams,
    ...(typeFilter !== 'ALL' ? { type: typeFilter } : {}),
    ...(categoryFilter !== 'ALL' ? { categoryId: categoryFilter } : {}),
    ...(paymentMethodFilter !== 'ALL' ? { paymentMethod: paymentMethodFilter } : {}),
    ...(search ? { search } : {}),
  };

  const listParams = {
    ...filterParams,
    page,
    limit: PAGE_SIZE,
  };

  const { data, isLoading } = useQuery({
    queryKey: ['transactions', 'list', listParams],
    queryFn: async () => {
      const response = await api.get('/transactions', { params: listParams });
      return response.data as { data: Transaction[]; totalPages: number };
    },
    placeholderData: (previous) => previous,
  });

  const transactions = data?.data ?? [];
  const totalPages = data?.totalPages ?? 1;

  // Resumo respeitando os filtros ativos (tipo/categoria/forma de
  // pagamento) — muda junto quando o usuário troca de Pix pra Crédito, etc.
  const { data: filteredSummary } = useQuery({
    queryKey: ['transactions', 'summary', 'filtered', filterParams],
    queryFn: async () => {
      const response = await api.get<SummaryResponse>('/transactions/summary', { params: filterParams });
      return response.data;
    },
  });

  // Quando o usuário criou o último lançamento de fato (createdAt), não a
  // data do lançamento em si (que é livremente editável). Sob o prefixo
  // 'transactions', então qualquer criação/edição já invalida isso também.
  const { data: lastAddedAt } = useQuery({
    queryKey: ['transactions', 'last-added'],
    queryFn: async () => {
      const response = await api.get<{ createdAt: string | null }>('/transactions/last-added');
      return response.data.createdAt;
    },
  });

  // Muda de período (contexto global) reseta a página, que pode não existir
  // mais no novo recorte.
  useEffect(() => {
    setPage(1);
  }, [month, year, viewMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const handleTypeFilterChange = (value: string) => {
    setTypeFilter(value);
    setPage(1);
  };

  const handleCategoryFilterChange = (value: string) => {
    setCategoryFilter(value);
    setPage(1);
  };

  const handlePaymentMethodFilterChange = (value: string) => {
    setPaymentMethodFilter(value);
    setPage(1);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  };

  const formatDate = (dateString: string) => {
    const datePart = dateString.split('T')[0];
    const [year, month, day] = datePart.split('-');
    return `${day}/${month}/${year}`;
  };

  // createdAt é um instante real (diferente de "date"), então aqui converte
  // pro horário local do navegador em vez de ler os campos em UTC.
  const formatDateTime = (isoString: string) => {
    const parsed = new Date(isoString);
    const date = parsed.toLocaleDateString('pt-BR');
    const time = parsed.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `${date} às ${time}`;
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const filename = buildExportFilename(year, viewMode === 'monthly' ? month : undefined);
      await downloadTransactionsCsv(filterParams, filename);
      notify('Exportação concluída!', 'success');
    } catch (error) {
      console.error('Erro ao exportar lançamentos:', error);
      notify((await readExportError(error)) ?? 'Erro ao exportar lançamentos. Tente novamente.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingTransaction(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (tx: Transaction) => {
    setEditingTransaction(tx);
    setIsModalOpen(true);
  };

  const handleSaveTransaction = async (data: NewTransactionData) => {
    try {
      let response;
      if (editingTransaction) {
        response = await api.put(`/transactions/${editingTransaction.id}`, data);
      } else if (data.installmentTotal && data.installmentTotal >= 2) {
        // Parcelamento cria uma Recurrence + todas as parcelas de uma vez,
        // não um lançamento único.
        response = await api.post('/recurrences', {
          description: data.description,
          totalAmount: data.amount,
          type: data.type,
          categoryId: data.categoryId,
          startDate: data.date,
          kind: 'INSTALLMENT',
          installmentTotal: data.installmentTotal,
          startInstallmentNumber: data.startInstallmentNumber,
          paymentMethod: data.paymentMethod,
        });
      } else {
        response = await api.post('/transactions', data);
      }
      // Invalida em vez de mexer no array local: o lançamento só deve
      // aparecer na lista se cair dentro do período/filtros selecionados, e
      // outras páginas (Dashboard) que dependem de transações também precisam
      // saber que os dados mudaram.
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
      const savedMessage = editingTransaction ? 'Lançamento atualizado.' : 'Lançamento adicionado.';
      const budgetAlert: BudgetAlert | null = response.data?.budgetAlert ?? null;
      if (budgetAlert) {
        notify(`${savedMessage} ${buildBudgetAlertMessage(budgetAlert)}`, 'warning', { duration: 8000 });
      } else {
        notify(editingTransaction ? 'Lançamento atualizado com sucesso!' : 'Lançamento adicionado com sucesso!', 'success');
      }
    } catch (error) {
      console.error('Erro ao salvar lançamento:', error);
      notify(editingTransaction ? 'Erro ao atualizar lançamento. Tente novamente.' : 'Erro ao criar lançamento. Tente novamente.', 'error');
    }
  };

  // Otimista: some da lista e fecha o diálogo na hora; a paginação
  // (total/totalPages) é reconciliada em segundo plano após confirmar.
  const handleConfirmDelete = () => {
    if (!deleteId) return;
    const idToDelete = deleteId;
    const listQueryKey = ['transactions', 'list', listParams];
    const previousData = queryClient.getQueryData(listQueryKey);

    queryClient.setQueryData(listQueryKey, (prev: typeof data) =>
      prev ? { ...prev, data: prev.data.filter((tx) => tx.id !== idToDelete) } : prev
    );
    setDeleteId(null);

    undoableDelete({
      message: 'Lançamento excluído.',
      errorMessage: 'Erro ao excluir lançamento. Tente novamente.',
      url: `/transactions/${idToDelete}`,
      restore: () => queryClient.setQueryData(listQueryKey, previousData),
      onCommitted: () => queryClient.invalidateQueries({ queryKey: ['transactions'] }),
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Barra de Ações Superior */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <TextField
            size="small"
            placeholder="Buscar por descrição"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            sx={{ minWidth: 220, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>Tipo</InputLabel>
            <Select
              value={typeFilter}
              label="Tipo"
              onChange={(e) => handleTypeFilterChange(e.target.value)}
              sx={{ borderRadius: 2 }}
            >
              <MenuItem value="ALL">Todos</MenuItem>
              <MenuItem value="INCOME">Receita</MenuItem>
              <MenuItem value="EXPENSE">Despesa</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>Categoria</InputLabel>
            <Select
              value={categoryFilter}
              label="Categoria"
              onChange={(e) => handleCategoryFilterChange(e.target.value)}
              sx={{ borderRadius: 2 }}
            >
              <MenuItem value="ALL">Todas</MenuItem>
              {categories.map((category) => (
                <MenuItem key={category.id} value={category.id}>
                  {category.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel>Forma de Pagamento</InputLabel>
            <Select
              value={paymentMethodFilter}
              label="Forma de Pagamento"
              onChange={(e) => handlePaymentMethodFilterChange(e.target.value)}
              sx={{ borderRadius: 2 }}
            >
              <MenuItem value="ALL">Todas</MenuItem>
              {PAYMENT_METHOD_FILTER_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.5 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <Button
              variant="outlined"
              startIcon={<FileDownloadRoundedIcon />}
              onClick={handleExportCsv}
              disabled={isExporting || transactions.length === 0}
              sx={{
                borderRadius: 2,
                px: 2.5,
                py: 1,
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              {isExporting ? 'Exportando...' : 'Exportar CSV'}
            </Button>
            <Button
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={handleOpenCreateModal}
              sx={{
                borderRadius: 2,
                px: 2.5,
                py: 1,
                textTransform: 'none',
                fontWeight: 600,
                boxShadow: 'none',
              }}
            >
              Novo Lançamento
            </Button>
          </Box>
          {lastAddedAt && (
            <Typography variant="caption" color="text.secondary">
              Atualizado em {formatDateTime(lastAddedAt)}
            </Typography>
          )}
        </Box>
      </Box>

      {/* Resumo respeitando os filtros ativos acima. */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card sx={{ borderRadius: 3, boxShadow: 'none', border: `1px solid ${theme.palette.divider}` }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2.5, '&:last-child': { pb: 2.5 } }}>
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'success.light', color: 'success.dark', display: 'flex' }}>
                <TrendingUpRoundedIcon />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Receitas
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: 'success.main' }}>
                  {formatCurrency(filteredSummary?.totalIncome ?? 0)}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card sx={{ borderRadius: 3, boxShadow: 'none', border: `1px solid ${theme.palette.divider}` }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2.5, '&:last-child': { pb: 2.5 } }}>
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'error.light', color: 'error.dark', display: 'flex' }}>
                <TrendingDownRoundedIcon />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Despesas
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: 'error.main' }}>
                  {formatCurrency(filteredSummary?.totalExpense ?? 0)}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card sx={{ borderRadius: 3, boxShadow: 'none', border: `1px solid ${theme.palette.divider}` }}>
            <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2.5, '&:last-child': { pb: 2.5 } }}>
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: 'primary.light', color: 'primary.dark', display: 'flex' }}>
                <AccountBalanceWalletRoundedIcon />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Saldo (filtrado)
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: 'text.primary' }}>
                  {formatCurrency(filteredSummary?.balance ?? 0)}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabela de Transações */}
      <Card
        sx={{
          borderRadius: 3,
          boxShadow: 'none',
          border: `1px solid ${theme.palette.divider}`,
          overflow: 'hidden',
        }}
      >
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          <TableContainer>
            <Table>
              <TableHead sx={{ bgcolor: 'action.hover' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Descrição</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Categoria</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Pagamento</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Data</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Valor</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, color: 'text.secondary' }}>Ações</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading ? (
                  <TableSkeleton rows={5} columns={6} />
                ) : transactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <EmptyState
                        variant="plain"
                        icon={<ReceiptLongRoundedIcon />}
                        message={
                          search
                            ? `Nenhum lançamento encontrado para "${search}"`
                            : 'Nenhum lançamento encontrado neste período'
                        }
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  transactions.map((tx) => {
                  const isIncome = tx.type === 'INCOME';
                  const CategoryIcon = getCategoryIconComponent(tx.category?.icon);

                  return (
                    <TableRow key={tx.id} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Box
                            sx={{
                              width: 32,
                              height: 32,
                              borderRadius: '50%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              bgcolor: isIncome ? 'success.light' : 'error.light',
                              color: isIncome ? 'success.dark' : 'error.dark',
                              opacity: 0.9,
                            }}
                          >
                            {isIncome ? (
                              <ArrowUpwardRoundedIcon fontSize="small" />
                            ) : (
                              <ArrowDownwardRoundedIcon fontSize="small" />
                            )}
                          </Box>
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {tx.description}
                          </Typography>
                          {tx.installmentNumber && tx.recurrence?.installmentTotal && (
                            <Chip
                              label={`${tx.installmentNumber}/${tx.recurrence.installmentTotal}`}
                              size="small"
                              sx={{ height: 20, fontSize: '0.7rem', fontWeight: 600, bgcolor: 'action.hover' }}
                            />
                          )}
                        </Box>
                      </TableCell>

                      <TableCell>
                        <Chip
                          icon={tx.category ? <CategoryIcon /> : undefined}
                          label={tx.category?.name || 'Sem categoria'}
                          size="small"
                          sx={{
                            borderRadius: 1.5,
                            bgcolor: 'action.hover',
                            color: 'text.primary',
                            fontWeight: 500,
                            '& .MuiChip-icon': { color: tx.category?.color },
                          }}
                        />
                      </TableCell>

                      <TableCell>
                        {tx.paymentMethod ? (
                          (() => {
                            const PaymentIcon = PAYMENT_METHOD_ICONS[tx.paymentMethod];
                            return (
                              <Chip
                                icon={<PaymentIcon />}
                                label={PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                                size="small"
                                sx={{ borderRadius: 1.5, bgcolor: 'action.hover', color: 'text.primary', fontWeight: 500 }}
                              />
                            );
                          })()
                        ) : (
                          <Typography variant="body2" color="text.disabled">—</Typography>
                        )}
                      </TableCell>

                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {formatDate(tx.date)}
                        </Typography>
                      </TableCell>

                      <TableCell>
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 600,
                            color: isIncome ? 'success.main' : 'error.main',
                          }}
                        >
                          {isIncome ? `+ ${formatCurrency(tx.amount)}` : `- ${formatCurrency(tx.amount)}`}
                        </Typography>
                      </TableCell>

                      <TableCell align="right">
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
                          <IconButton size="small" onClick={() => handleOpenEditModal(tx)}>
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                          <IconButton size="small" color="default" onClick={() => setDeleteId(tx.id)}>
                            <DeleteOutlineRoundedIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Pagination
            count={totalPages}
            page={page}
            onChange={(_, value) => setPage(value)}
            color="primary"
            shape="rounded"
          />
        </Box>
      )}

      <TransactionModal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTransaction(null);
        }}
        onSubmit={handleSaveTransaction}
        transaction={editingTransaction}
      />

      <ConfirmDialog
        open={!!deleteId}
        title="Excluir lançamento"
        message="Tem certeza que deseja excluir este lançamento? Esta ação não pode ser desfeita."
        onClose={() => setDeleteId(null)}
        onConfirm={handleConfirmDelete}
      />
    </Box>
  );
};