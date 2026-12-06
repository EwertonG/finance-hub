import React, { useEffect, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import { api } from '../../../services/api';
import { useCategories } from '../../../hooks/useCategories';
import { useNotification } from '../../../contexts/NotificationContext';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS, type PaymentMethod } from '../../../constants/paymentMethods';
import type { Installment } from '../types';

interface InstallmentModalProps {
  open: boolean;
  installment: Installment | null;
  onClose: () => void;
  onSaved: () => void;
}

export const InstallmentModal: React.FC<InstallmentModalProps> = ({ open, installment, onClose, onSaved }) => {
  const { notify } = useNotification();
  const { data: categories = [] } = useCategories();

  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open || !installment) return;
    setDescription(installment.description);
    setCategory(installment.categoryId ?? '');
    setPaymentMethod(installment.paymentMethod ?? '');
  }, [open, installment]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!installment || !description.trim()) return;

    try {
      setIsSaving(true);
      await api.put(`/recurrences/${installment.id}`, {
        description: description.trim(),
        categoryId: category || null,
        paymentMethod: paymentMethod || null,
      });
      onSaved();
      onClose();
    } catch (error: any) {
      notify(error.response?.data?.error || 'Erro ao atualizar o parcelamento.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: 3, p: 1 } } }}>
      <DialogTitle sx={{ fontWeight: 700 }}>Editar parcelamento</DialogTitle>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, pt: 1 }}>
          <TextField
            label="Descrição"
            fullWidth
            required
            size="small"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            autoFocus
          />
          <TextField select label="Categoria" fullWidth size="small" value={category} onChange={(e) => setCategory(e.target.value)}>
            <MenuItem value="">Sem categoria</MenuItem>
            {categories.map((cat) => (
              <MenuItem key={cat.id} value={cat.id}>
                {cat.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Forma de pagamento"
            fullWidth
            size="small"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}
          >
            <MenuItem value="">Não informado</MenuItem>
            {PAYMENT_METHODS.map((method) => (
              <MenuItem key={method} value={method}>
                {PAYMENT_METHOD_LABELS[method]}
              </MenuItem>
            ))}
          </TextField>
          <Typography variant="caption" color="text.secondary">
            As mudanças valem para todas as parcelas. Para mudar o valor ou o número de parcelas, exclua a compra e
            lance de novo.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isSaving} sx={{ textTransform: 'none', fontWeight: 600 }}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSaving}
            sx={{ borderRadius: 2, px: 3, textTransform: 'none', fontWeight: 600, boxShadow: 'none' }}
          >
            {isSaving ? 'Salvando...' : 'Salvar'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
