import React from 'react';
import {
  Box,
  Checkbox,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
} from '@mui/material';
import EmptyState from './EmptyState';

export interface DataTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  selectable?: boolean;
  selectedKeys?: string[];
  onSelectionChange?: (keys: string[]) => void;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription,
  selectable = false,
  selectedKeys = [],
  onSelectionChange,
  sortKey,
  sortDir = 'asc',
  onSort,
  onRowClick,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <Box sx={{ p: 2, borderRadius: '16px', border: '1px solid #E6E8F0', bgcolor: '#FFFFFF' }}>
        {[1, 2, 3].map((row) => (
          <Skeleton key={row} height={42} sx={{ my: 0.75 }} />
        ))}
      </Box>
    );
  }

  if (rows.length === 0) {
    return (
      <Box sx={{ p: 2, borderRadius: '16px', border: '1px solid #E6E8F0', bgcolor: '#FFFFFF' }}>
        <EmptyState dashed title={emptyTitle} description={emptyDescription} />
      </Box>
    );
  }

  const allKeys = rows.map(rowKey);
  const allSelected = allKeys.length > 0 && allKeys.every((k) => selectedKeys.includes(k));

  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            {selectable && (
              <TableCell padding="checkbox">
                <Checkbox
                  size="small"
                  checked={allSelected}
                  indeterminate={selectedKeys.length > 0 && !allSelected}
                  slotProps={{ input: { 'aria-label': 'Chọn tất cả dòng' } }}
                  onChange={(e) => {
                    onSelectionChange?.(e.target.checked ? allKeys : []);
                  }}
                />
              </TableCell>
            )}
            {columns.map((col) => (
              <TableCell key={col.key} align={col.align || 'left'}>
                {col.sortable && onSort ? (
                  <TableSortLabel
                    active={sortKey === col.key}
                    direction={sortKey === col.key ? sortDir : 'asc'}
                    onClick={() => onSort(col.key)}
                  >
                    {col.label}
                  </TableSortLabel>
                ) : (
                  col.label
                )}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => {
            const key = rowKey(row);
            const checked = selectedKeys.includes(key);
            return (
              <TableRow
                key={key}
                hover={Boolean(onRowClick)}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                sx={{ cursor: onRowClick ? 'pointer' : 'default' }}
              >
                {selectable && (
                  <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      size="small"
                      checked={checked}
                      slotProps={{ input: { 'aria-label': `Chọn dòng ${key}` } }}
                      onChange={(e) => {
                        if (!onSelectionChange) return;
                        onSelectionChange(
                          e.target.checked
                            ? [...selectedKeys, key]
                            : selectedKeys.filter((item) => item !== key),
                        );
                      }}
                    />
                  </TableCell>
                )}
                {columns.map((col) => (
                  <TableCell key={col.key} align={col.align || 'left'}>
                    {col.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export default DataTable;
