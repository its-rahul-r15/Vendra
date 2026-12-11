import React, { useState, useEffect, useMemo } from 'react';
import { Search, RefreshCw } from 'lucide-react';
import { api } from '@/services/api';
import { Pagination } from '@/components/common/Pagination';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function formatShortDate(dateValue) {
  if (!dateValue) return 'Recent';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [resourceFilter, setResourceFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await api.getAuditLogs({ limit: 100 });
      setLogs(Array.isArray(data) ? data : []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const resources = useMemo(
    () => [...new Set(logs.map((l) => l.resource).filter(Boolean))],
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const s = search.toLowerCase().trim();
    return logs.filter((log) => {
      const matchRes = resourceFilter === 'ALL' || log.resource === resourceFilter;
      const matchSearch =
        !s ||
        (log.action || '').toLowerCase().includes(s) ||
        (log.resource || '').toLowerCase().includes(s) ||
        (log.admin?.name || '').toLowerCase().includes(s) ||
        (log.admin?.email || '').toLowerCase().includes(s) ||
        (log.ipAddress || '').includes(s);
      return matchRes && matchSearch;
    });
  }, [logs, search, resourceFilter]);

  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, page, pageSize]);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-[#e2ece8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              System Audit Logs
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Immutable trail of administrative actions, fee edits, and overrides
            </p>
          </div>
          <Button onClick={loadLogs} className="rounded-xl h-10 text-xs font-bold">
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Logs</span>
          </Button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <Input
              placeholder="Search..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-full bg-[#f7fbfa] border-[#e2ece8] pl-10 text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={resourceFilter}
              onValueChange={(val) => {
                setResourceFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[145px] rounded-full border-[#e2ece8] bg-[#f7fbfa] px-3.5 text-xs font-semibold text-slate-700">
                <SelectValue placeholder="Resource" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Resources</SelectItem>
                {resources.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-2xl border border-[#edf4f1] overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#f8fcfb] hover:bg-[#f8fcfb]">
                <TableHead>ID</TableHead>
                <TableHead>Admin Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Resource Target</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead className="text-right">Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLogs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-slate-500">
                    No audit logs recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedLogs.map((log, idx) => (
                  <TableRow key={log._id || idx}>
                    <TableCell className="font-mono text-xs text-slate-500">
                      #{String(log._id || idx + 1).slice(-5)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <Avatar className="size-8 border border-[#e2ece8]">
                          <AvatarFallback className="text-[11px]">
                            {(log.admin?.name?.[0] || 'A').toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-semibold text-slate-900 text-xs">
                            {log.admin?.name || log.actor?.role || 'System'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {log.admin?.email || (log.actor?.id ? `ID: ${String(log.actor.id).slice(-6)}` : 'automated@vendra.com')}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center rounded-full bg-[#fef3c7] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#b45309]">
                        {log.action}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">
                      <span className="inline-flex items-center rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803d]">
                        {log.resource || 'Entity'}
                      </span>
                      {log.resourceId && (
                        <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                          #{String(log.resourceId).slice(-6)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-500">
                      {log.ipAddress || '127.0.0.1'}
                    </TableCell>
                    <TableCell className="text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatShortDate(log.at || log.createdAt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Pagination
        currentPage={page}
        totalItems={filteredLogs.length}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[15, 30, 50]}
      />
    </div>
  );
};
