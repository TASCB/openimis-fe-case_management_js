import React, { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useIntl } from 'react-intl';
import {
  Button, Checkbox, Divider, FormControlLabel, Grid, Paper, Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import {
  ConstantBasedPicker, decodeId, formatDateFromISO, historyPush, NumberInput,
  ProgressOrError, PublishedComponent, SearcherPane, Table, TextInput, useHistory, useModulesManager,
  useTranslations,
} from '@openimis/fe-core';
import {
  codeLabel, downloadCsv, labelCsv, useLatestCallback,
} from '@openimis/fe-tasaf_common';

import {
  CASE_REPORT_FILTERS, CASE_REPORT_PICKERS, MODULE_NAME, ROUTE_REF_GROUP,
} from '../../constants';
import { fetchCaseReport } from '../../actions';
import { fieldLabel, show } from '../PendingReviewDialog';

const PAGE_SIZES = [25, 50, 100];
const TIME_COLUMNS = ['submitted', 'at', 'generated'];
const DATE_COLUMNS = ['effective', 'date_of_death'];
const CODED_COLUMNS = ['type', 'channel', 'change'];
const CSV_CODED_COLUMNS = [
  ...CODED_COLUMNS, 'status', 'stage', 'level', 'mode', 'flag', 'item_status', 'pre_audit',
];
const CSV_TITLES = { changes_text: 'changes', fields_text: 'fields' };
const DEFAULT_FILTERS = { beforePayment: { days: 14 } };
const DEFAULT_DAYS_BACK = 30;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const useStyles = makeStyles((theme) => ({
  paper: { ...theme.paper.paper, '& table tfoot': { display: 'table-footer-group' } },
  item: theme.paper.item,
  paperHeader: theme.paper.header,
  paperHeaderTitle: theme.paper.title,
  paperHeaderAction: { ...theme.paper.action, display: 'flex', justifyContent: 'flex-end', alignItems: 'center' },
  help: { color: theme.palette.grey[600], fontSize: '0.8125rem', padding: theme.spacing(1, 2) },
  nowrap: { whiteSpace: 'nowrap' },
  sub: { display: 'block', color: theme.palette.grey[600], fontSize: '0.75rem' },
  changes: { display: 'block', minWidth: 200 },
  line: { display: 'block' },
}));

const csvName = (kind) => `case-management-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;

const uuidOf = (node) => {
  if (!node) return null;
  if (node.uuid) return node.uuid;
  return UUID_RE.test(node.id) ? node.id : decodeId(node.id);
};

const queryFilters = (kind, filters) => {
  const out = {};
  CASE_REPORT_FILTERS[kind].forEach((key) => {
    const value = filters[key];
    if (value === null || value === undefined || value === '' || value === false) return;
    if (key === 'district') out.district = uuidOf(value);
    else if (key === 'paymentCycle') out.paymentCycle = uuidOf(value);
    else if (CASE_REPORT_PICKERS[key]) out[key] = [value];
    else out[key] = value;
  });
  return out;
};

function CaseReport({ kind, initialFilters }) {
  const classes = useStyles();
  const dispatch = useDispatch();
  const intl = useIntl();
  const history = useHistory();
  const modulesManager = useModulesManager();
  const { formatMessage, formatMessageWithValues } = useTranslations(MODULE_NAME, modulesManager);
  const keys = CASE_REPORT_FILTERS[kind];
  const defaults = DEFAULT_FILTERS[kind] ?? {};
  const [filters, setFilters] = useState({ ...defaults, ...(initialFilters ?? {}) });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const waitsForWindow = keys.includes('paymentCycle') && !applied.paymentCycle;

  useEffect(() => {
    if (waitsForWindow) {
      setData(null);
      return undefined;
    }
    let live = true;
    setData(null);
    setError(null);
    dispatch(fetchCaseReport(kind, queryFilters(kind, applied), { page, pageSize })).then((result) => {
      if (!live) return;
      if (!result) setError(formatMessage('report.loadFailed'));
      setData(result);
    });
    return () => { live = false; };
  }, [kind, applied, page, pageSize]);

  const label = (prefix, code) => codeLabel(intl, `${MODULE_NAME}.${prefix}.${code}`, code);
  const when = (iso) => (iso
    ? `${formatDateFromISO(modulesManager, intl, iso)} ${String(iso).slice(11, 16)}`.trim() : '');
  const sub = (text) => (text ? <span className={classes.sub}>{text}</span> : null);

  const decision = (row) => (
    <span>
      {label('report.value', row.decision)}
      {sub([row.decided_by, when(row.resolved)].filter(Boolean).join(' · '))}
      {row.tmo_by && sub(formatMessageWithValues('report.tmoStep', { who: row.tmo_by, when: when(row.tmo_at) }))}
    </span>
  );

  const changes = (list) => (
    <span className={classes.changes}>
      {(list ?? []).map((c) => (
        <span key={c.field} className={classes.line}>
          {`${fieldLabel(intl, c.field)}: ${show(intl, c.before)} → ${show(intl, c.after)}`}
        </span>
      ))}
    </span>
  );

  const value = (column) => (row) => {
    const v = row[column];
    if (column === 'decision') return decision(row);
    if (column === 'changes' || column === 'fields') return changes(v);
    if (column === 'reactivated') {
      return v ? <span className={classes.nowrap}>{when(v)}{sub(row.reactivated_by)}</span> : '';
    }
    if (v === null || v === undefined || v === '') return '';
    if (column === 'district') return <span>{v}{sub(row.village)}</span>;
    if (column === 'hhid') return <span className={classes.nowrap}>{v}</span>;
    if (TIME_COLUMNS.includes(column)) {
      return (
        <span className={classes.nowrap}>
          {formatDateFromISO(modulesManager, intl, v)}
          {sub(String(v).slice(11, 16))}
        </span>
      );
    }
    if (DATE_COLUMNS.includes(column)) {
      return <span className={classes.nowrap}>{formatDateFromISO(modulesManager, intl, v)}</span>;
    }
    if (column === 'reason') return <span>{label('reasonCode', v)}{sub(row.reason_text)}</span>;
    if (column === 'exit') return <span>{label('report.value', v)}{sub(label('report.value', row.mode))}</span>;
    if (column === 'flag') {
      return (
        <span>
          {label('report.value', v)}
          {row.days_before !== null && sub(formatMessageWithValues('report.daysBefore', { days: row.days_before }))}
        </span>
      );
    }
    if (column === 'account') {
      return (
        <span>
          {formatMessage(`report.verification.${v}`)}
          {row.pre_audit && sub(`${formatMessage('report.col.pre_audit')}: ${label('report.value', row.pre_audit)}`)}
        </span>
      );
    }
    if (column === 'amount') return Number(v).toLocaleString();
    if (column === 'change_vs_previous') return `${v > 0 ? '+' : ''}${v}%`;
    if (typeof v === 'boolean') return formatMessage(v ? 'report.yes' : 'report.no');
    if (CODED_COLUMNS.includes(column)) return label('report.value', v);
    return String(v);
  };

  const open = (row) => {
    if (row._district) {
      const params = new URLSearchParams({ tab: 'caseManagement', report: 'dataUpdates' });
      const district = { uuid: row._district, code: row._code, name: row.district };
      history.push({
        pathname: history.location.pathname,
        search: params.toString(),
        state: { caseReportFilters: { district, dateFrom: row._from, dateTo: row._to } },
      });
    } else if (row._group) {
      historyPush(modulesManager, history, ROUTE_REF_GROUP, [row._group]);
    }
  };

  const csvCell = (column, text) => {
    if (column === 'reason') return label('reasonCode', text);
    if (column === 'verification') return label('report.verification', text);
    if (CSV_CODED_COLUMNS.includes(column)) return label('report.value', text);
    if (column === 'material' || column === 'was_representative') {
      return formatMessage(text === 'True' ? 'report.yes' : 'report.no');
    }
    // "account_number: 1 → 2; school of Asha: ..." with each field's label
    if (CSV_TITLES[column]) {
      return text.replace(/(^|; )([a-z][\w.]*)(?= of |: )/g, (_, before, field) => before + fieldLabel(intl, field));
    }
    return text;
  };
  const exportCsv = async () => {
    setExporting(true);
    const result = await dispatch(fetchCaseReport(kind, queryFilters(kind, applied), { exportCsv: true }));
    setExporting(false);
    if (result?.csv !== undefined) {
      const heading = (column) => label('report.col', CSV_TITLES[column] ?? column);
      downloadCsv(labelCsv(result.csv, heading, csvCell), csvName(kind));
    } else setError(formatMessage('report.exportFailed'));
  };

  const period = () => {
    const to = applied.dateTo || new Date().toISOString().slice(0, 10);
    const from = applied.dateFrom || new Date(new Date(to).getTime() - DEFAULT_DAYS_BACK * 86400000)
      .toISOString().slice(0, 10);
    return `${formatDateFromISO(modulesManager, intl, from)} – ${formatDateFromISO(modulesManager, intl, to)}`;
  };
  const title = kind === 'byDistrict'
    ? formatMessageWithValues('report.withPeriod', { title: formatMessage(`report.${kind}`), period: period() })
    : formatMessage(`report.${kind}`);
  const set = (key) => (v) => setFilters({ ...filters, [key]: v ?? '' });
  const apply = useLatestCallback(() => { setPage(0); setApplied({ ...filters }); });
  const reset = () => { setFilters(defaults); setPage(0); setApplied(defaults); };
  const cell = (key, children) => (
    <Grid key={key} item xs={12} sm={6} md={3} className={classes.item}>{children}</Grid>
  );

  const fields = keys.map((key) => {
    if (key === 'dateFrom' || key === 'dateTo') {
      return cell(key, (
        <PublishedComponent
          pubRef="core.DatePicker"
          module={MODULE_NAME}
          label={`report.filter.${key}`}
          value={filters[key] || null}
          onChange={set(key)}
        />
      ));
    }
    if (key === 'district') {
      return cell(key, (
        <PublishedComponent
          pubRef="location.LocationPicker"
          locationLevel={1}
          value={filters.district || null}
          withNull
          required={false}
          filterLabels={false}
          onChange={set('district')}
        />
      ));
    }
    if (key === 'paymentCycle') {
      return cell(key, (
        <PublishedComponent
          pubRef="paymentCycle.PaymentCyclePicker"
          withLabel
          required
          label={formatMessage('report.filter.paymentCycle')}
          value={filters.paymentCycle || null}
          onChange={set('paymentCycle')}
        />
      ));
    }
    if (key === 'days') {
      return cell(key, (
        <NumberInput
          module={MODULE_NAME}
          label="report.filter.days"
          min={1}
          max={90}
          value={filters.days ?? ''}
          onChange={set('days')}
        />
      ));
    }
    if (key === 'search') {
      return cell(key, (
        <TextInput
          module={MODULE_NAME}
          label="report.filter.search"
          value={filters.search ?? ''}
          onChange={set('search')}
        />
      ));
    }
    if (CASE_REPORT_PICKERS[key]) {
      return cell(key, (
        <ConstantBasedPicker
          module={MODULE_NAME}
          label={`report.filter.${key}`}
          constants={CASE_REPORT_PICKERS[key]}
          value={filters[key] || null}
          onChange={set(key)}
        />
      ));
    }
    return cell(key, (
      <FormControlLabel
        control={<Checkbox color="primary" checked={!!filters[key]} onChange={(e) => set(key)(e.target.checked)} />}
        label={formatMessage(`report.filter.${key}`)}
      />
    ));
  });

  return (
    <>
      <SearcherPane module={MODULE_NAME} filterPane={<Grid container>{fields}</Grid>} reset={reset} refresh={apply} />
      <Paper className={classes.paper}>
        <Grid container alignItems="center" className={classes.paperHeader}>
          <Grid item xs={8} className={classes.paperHeaderTitle}>
            {waitsForWindow ? title : formatMessageWithValues('report.heading', {
              title, count: data ? data.total.toLocaleString() : '…',
            })}
          </Grid>
          <Grid item xs={4} className={classes.paperHeaderAction}>
            <Button color="primary" onClick={exportCsv} disabled={exporting || !data?.total}>
              {formatMessage('report.export')}
            </Button>
          </Grid>
        </Grid>
        <Divider />
        <Typography className={classes.help}>
          {formatMessage(waitsForWindow ? 'report.chooseWindow' : `report.${kind}.help`)}
        </Typography>
        {error && <Typography className={classes.help}>{error}</Typography>}
        {!waitsForWindow && <ProgressOrError progress={!data && !error} />}
        {data && (
          <Table
            module={MODULE_NAME}
            headers={data.columns.map((c) => `report.col.${c}`)}
            itemFormatters={data.columns.map(value)}
            items={data.rows}
            onDoubleClick={open}
            withPagination
            count={data.total}
            page={page}
            pageSize={pageSize}
            rowsPerPageOptions={PAGE_SIZES}
            onChangePage={(_, p) => setPage(p)}
            onChangeRowsPerPage={(size) => { setPageSize(Number(size)); setPage(0); }}
          />
        )}
      </Paper>
    </>
  );
}

const report = (kind) => function CaseReportOf() {
  const history = useHistory();
  return <CaseReport kind={kind} initialFilters={history.location.state?.caseReportFilters} />;
};

export const CASE_REPORTS = Object.keys(CASE_REPORT_FILTERS)
  .map((kind) => ({ key: kind, label: `report.${kind}`, component: report(kind) }));

export default CaseReport;
