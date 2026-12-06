import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Card,
  CardContent,
  Chip,
  IconButton,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import CreditScoreRoundedIcon from '@mui/icons-material/CreditScoreRounded';
import { api } from '../../services/api';
import { useNotification } from '../../contexts/NotificationContext';
import { useUndoableDelete } from '../../hooks/useUndoableDelete';
import { EmptyState } from '../../components/EmptyState';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TableSkeleton } from '../../components/TableSkeleton';
import { InstallmentModal } from './components/InstallmentModal';
import type { Installment } from './types';

const INSTALLMENTS_QUERY_KEY = ['recurrences', 'INSTALLMENT'];

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

const formatDate = (iso: string) => {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
};

export const Installments: React.FC = () => {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { notify } = useNotification();
  const undoableDelete = useUndoableDelete();

  const [editing, setEditing] = useState<Installment | null>(null);
  const [deleting, setDeleting] = useState<Installment | null>(null);

  const { data: installments = [], isLoading } = useQuery({
    queryKey: INSTALLMENTS_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<Installment[]>('/recurrences', { params: { kind: 'INSTALLMENT' } });
      return response.data;
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['recurrences'] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
  };

  const handleSaved = () => {
    refresh();
    notify('Parcelamento atualizado em todas as parcelas.', 'success');
  };

  const handleConfirmDelete = () => {
    if (!deleting) return;
    const target = deleting;
    const previous = queryClient.getQueryData<Installment[]>(INSTALLMENTS_QUERY_KEY);

    queryClient.setQueryData<Installment[]>(INSTALLMENTS_QUERY_KEY, (prev = []) => prev.filter((i) => i.id !== target.id));
    setDeleting(null);

    undoableDelete({
      message: `Compra "${target.description}" excluída com todas as parcelas.`,
      errorMessage: 'Erro ao excluir o parcelamento. Tente novamente.',
      url: `/recurrences/${target.id}?deleteTransactions=true`,
      restore: () => queryClient.setQueryData(INSTALLMENTS_QUERY_KEY, previous),
      onCommitted: refresh,
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Card sx={{ borderRadius: 3, boxShadow: 'none', border: `1px solid ${theme.palette.divider}`, overflow: 'hidden' }}>
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          <TableContainer>
            <Table>
              <TableHead sx={{ bgcolor: 'action.hover' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Compra</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Parcelas pagas</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Valor total</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Falta pagar</TableCell>
                  <TableCell sx={{ fontWeight: 600, color: 'text.secondary' }}>Próxima parcela</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, color: 'text.secondary' }}>Ações</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading ? (
                  <TableSkeleton rows={4} columns={6} />
                ) : installments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <EmptyState
                        variant="plain"
                        icon={<CreditScoreRoundedIcon />}
                        message="Nenhuma compra parcelada. Para criar, use Novo Lançamento e marque a opção de parcelar."
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  installments.map((installment) => {
                    const { paidCount, count, totalAmount, remainingAmount, nextDate } = installment.installmentSummary;
                    const progress = count > 0 ? (paidCount / count) * 100 : 0;
                    return (
                      <TableRow key={installment.id} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {installment.description}
                          </Typography>
                          <Chip
                            label={installment.category?.name || 'Sem categoria'}
                            size="small"
                            sx={{ mt: 0.5, borderRadius: 1.5, bgcolor: 'action.hover', fontWeight: 500 }}
                          />
                        </TableCell>
                        <TableCell sx={{ minWidth: 140 }}>
                          <Typography variant="body2">
                            {paidCount} de {count}
                          </Typography>
                          <LinearProgress
                            variant="determinate"
                            value={progress}
                            sx={{ mt: 0.5, height: 6, borderRadius: 3 }}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {formatCurrency(totalAmount)}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: remainingAmount > 0 ? 'error.main' : 'success.main' }}>
                            {remainingAmount > 0 ? formatCurrency(remainingAmount) : 'Quitada'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" color="text.secondary">
                            {nextDate ? formatDate(nextDate) : '—'}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
                            <Tooltip title="Editar">
                              <IconButton size="small" onClick={() => setEditing(installment)}>
                                <EditRoundedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Excluir a compra inteira">
                              <IconButton size="small" onClick={() => setDeleting(installment)}>
                                <DeleteOutlineRoundedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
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

      <InstallmentModal
        open={Boolean(editing)}
        installment={editing}
        onClose={() => setEditing(null)}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Excluir a compra inteira"
        message={
          deleting
            ? `Todas as ${deleting.installmentSummary.count} parcelas de "${deleting.description}" serão apagadas, inclusive as já pagas.`
            : ''
        }
        onClose={() => setDeleting(null)}
        onConfirm={handleConfirmDelete}
      />
    </Box>
  );
};
