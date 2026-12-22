import React, { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useIntl } from 'react-intl';
import {
  Chip, Grid, Paper, Tab,
} from '@material-ui/core';
import GetAppIcon from '@material-ui/icons/GetApp';
import { makeStyles } from '@material-ui/core/styles';
import {
  coreAlert, downloadExport, formatDateTimeFromISO, formatMessage, formatMessageWithValues, Helmet, historyPush,
  PublishedComponent, Searcher, useModulesManager,
} from '@openimis/fe-core';

import {
  exportAccountCorrections, fetchAccountCorrections, fetchAccountsToChange, fetchHouseholdsWithoutAccount,
} from '../actions';
import AccountCorrectionFilter from '../components/AccountCorrectionFilter';
import {
  CASE_DEFAULT_PAGE_SIZE, CASE_ROWS_PER_PAGE_OPTIONS, MODULE_NAME, REASON_NO_ACCOUNT,
  RIGHT_ACCOUNT_CORRECTION_SEARCH, ROUTE_CASE_ACCOUNT_CORRECTION, ROUTE_REF_GROUP, TAB_ACCOUNT_CORRECTIONS,
  TAB_CHANGE_OF_ACCOUNT,
} from '../constants';

const useStyles = makeStyles((theme) => ({
  page: { padding: theme.spacing(2) },
  paper: theme.paper.paper,
  tableTitle: theme.table.title,
  tabs: { display: 'flex', alignItems: 'center' },
  selectedTab: { borderBottom: '4px solid white' },
  unselectedTab: { borderBottom: '4px solid transparent' },
  reason: { color: theme.palette.error.main },
  mono: { fontVariantNumeric: 'tabular-nums' },
  channel: { fontSize: '0.7rem', height: 20, marginRight: 8 },
}));

const CORRECTIONS_FILTERS_KEY = 'caseManagementAccountCorrections';
const CHANGE_FILTERS_KEY = 'caseManagementChangeOfAccount';

const ChangeOfAccountFilter = (props) => <AccountCorrectionFilter {...props} showReason={false} />;
const EXPORT_FILTERS = /^(reason|hhid|accountNumber_Icontains|fspType|fspCode|locationId|recipientName):/;

function CorrectionsPanel({ history, linkedReason }) {
  const classes = useStyles();
  const intl = useIntl();
  const dispatch = useDispatch();
  const state = useSelector((s) => s.caseManagement);
  const modulesManager = useModulesManager();
  const [noAccount, setNoAccount] = useState(false);
  const [lastParams, setLastParams] = useState([]);
  const [ready, setReady] = useState(!linkedReason);
  const t = (key) => formatMessage(intl, MODULE_NAME, key);

  useEffect(() => {
    if (!linkedReason) return;
    dispatch({
      type: 'CORE_CACHE_FILTER',
      payload: { [CORRECTIONS_FILTERS_KEY]: { reason: { value: linkedReason, filter: `reason: "${linkedReason}"` } } },
    });
    setReady(true);
  }, []);

  const fetch = useCallback((params) => {
    const wantsNoAccount = params.some((p) => p === `reason: "${REASON_NO_ACCOUNT}"`);
    setNoAccount(wantsNoAccount);
    setLastParams(params);
    return dispatch(wantsNoAccount ? fetchHouseholdsWithoutAccount(params) : fetchAccountCorrections(params));
  }, [dispatch]);

  if (!ready) return null;

  const noAccountHeaders = () => [
    t('accountCorrections.hhid'), t('accountCorrections.recipient'), t('accountCorrections.benefitPlan'),
    t('accountCorrections.location'), t('accountCorrections.status'),
  ];
  const noAccountFormatters = () => [
    (row) => row.hhid ?? '-',
    (row) => row.recipientName ?? '-',
    (row) => row.benefitPlanName ?? '-',
    (row) => row.locationName ?? '-',
    (row) => (row.waitingForApproval ? t('accountCorrections.waitingForApproval') : '-'),
  ];
  const headers = () => [
    t('accountCorrections.hhid'), t('accountCorrections.recipient'), t('accountCorrections.fsp'),
    t('accountCorrections.accountNumber'), t('accountCorrections.reason'), t('accountCorrections.failedOn'),
    t('accountCorrections.location'),
  ];
  const itemFormatters = () => [
    (row) => row.hhid ?? '-',
    (row) => row.recipientName ?? '-',
    (row) => row.fspName ?? '-',
    (row) => <span className={classes.mono}>{row.accountNumber ?? '-'}</span>,
    (row) => (
      <>
        {row.waitingForApproval && (
          <Chip size="small" color="primary" className={classes.channel} label={t('accountCorrections.changeWaiting')} />
        )}
        {row.withdrawn && <Chip size="small" className={classes.channel} label={t('accountCorrections.notSent')} />}
        <span className={classes.reason}>{row.failureReason ?? t('accountCorrections.noReason')}</span>
      </>
    ),
    (row) => (row.failedOn ? formatDateTimeFromISO(modulesManager, intl, row.failedOn) : '-'),
    (row) => row.locationName ?? '-',
  ];

  const download = (format) => async () => {
    const filters = lastParams.filter((p) => EXPORT_FILTERS.test(p));
    const response = await dispatch(exportAccountCorrections([...filters, `fileFormat: "${format}"`]));
    const name = response?.payload?.data?.accountCorrectionExport;
    if (name) downloadExport(name, `${t('accountCorrections.download.filename')}.${format}`, format)();
    else dispatch(coreAlert(t('accountCorrections.download'), t('accountCorrections.download.failed')));
  };
  const csvDownload = [{
    label: t('accountCorrections.download.csv'), icon: <GetAppIcon />, onClick: download('csv'),
    authorized: !noAccount,
  }];

  const openHousehold = (row) => historyPush(modulesManager, history, ROUTE_REF_GROUP, [row.groupId]);
  const openCorrection = (row) => history.push(`/${ROUTE_CASE_ACCOUNT_CORRECTION}/${row.uuid}`);

  return (
    <Searcher
      module={MODULE_NAME}
      FilterPane={AccountCorrectionFilter}
      fetch={fetch}
      items={noAccount ? state.noAccount : state.accountCorrections}
      itemsPageInfo={noAccount ? state.noAccountPageInfo : state.accountCorrectionsPageInfo}
      fetchingItems={noAccount ? state.fetchingNoAccount : state.fetchingAccountCorrections}
      fetchedItems={noAccount ? state.fetchedNoAccount : state.fetchedAccountCorrections}
      errorItems={noAccount ? state.errorNoAccount : state.errorAccountCorrections}
      tableTitle={noAccount
        ? formatMessageWithValues(intl, MODULE_NAME, 'accountCorrections.noAccount.results', { count: state.noAccountTotalCount ?? 0 })
        : formatMessageWithValues(intl, MODULE_NAME, 'accountCorrections.results', { count: state.accountCorrectionsTotalCount ?? 0 })}
      headers={noAccount ? noAccountHeaders : headers}
      itemFormatters={noAccount ? noAccountFormatters : itemFormatters}
      cacheFiltersKey={CORRECTIONS_FILTERS_KEY}
      rowIdentifier={(row) => (noAccount ? row.id : row.uuid)}
      onDoubleClick={noAccount ? openHousehold : openCorrection}
      defaultPageSize={CASE_DEFAULT_PAGE_SIZE}
      rowsPerPageOptions={CASE_ROWS_PER_PAGE_OPTIONS}
      exportable={!noAccount}
      exportFetch={download('xlsx')}
      exportFields={['id']}
      exportFieldsColumns={{ id: 'ID' }}
      exportFieldLabel={t('accountCorrections.download.xlsx')}
      downloadWithIconButton
      searcherActions={csvDownload}
      searcherActionsPosition="header-right"
    />
  );
}

function ChangeOfAccountPanel({ history }) {
  const classes = useStyles();
  const intl = useIntl();
  const dispatch = useDispatch();
  const state = useSelector((s) => s.caseManagement);
  const t = (key) => formatMessage(intl, MODULE_NAME, key);

  const fetch = useCallback((params) => dispatch(fetchAccountsToChange(params)), [dispatch]);

  const headers = () => [
    t('accountCorrections.hhid'), t('accountCorrections.recipient'), t('accountCorrections.fsp'),
    t('accountCorrections.accountNumber'), t('changeOfAccount.verification'), t('accountCorrections.location'),
  ];
  const itemFormatters = () => [
    (row) => row.hhid ?? '-',
    (row) => row.recipientName ?? '-',
    (row) => row.fspName ?? '-',
    (row) => <span className={classes.mono}>{row.accountNumber ?? '-'}</span>,
    (row) => (
      <>
        {row.waitingForApproval && (
          <Chip size="small" color="primary" className={classes.channel} label={t('accountCorrections.changeWaiting')} />
        )}
        {row.verificationStatus ? t(`changeOfAccount.verification.${row.verificationStatus}`) : '-'}
      </>
    ),
    (row) => row.locationName ?? '-',
  ];

  const openAccount = (row) => history.push(`/${ROUTE_CASE_ACCOUNT_CORRECTION}/${row.uuid}?mode=change`);

  return (
    <Searcher
      module={MODULE_NAME}
      FilterPane={ChangeOfAccountFilter}
      fetch={fetch}
      items={state.accountCorrections}
      itemsPageInfo={state.accountCorrectionsPageInfo}
      fetchingItems={state.fetchingAccountCorrections}
      fetchedItems={state.fetchedAccountCorrections}
      errorItems={state.errorAccountCorrections}
      tableTitle={formatMessageWithValues(intl, MODULE_NAME, 'changeOfAccount.results',
        { count: state.accountCorrectionsTotalCount ?? 0 })}
      headers={headers}
      itemFormatters={itemFormatters}
      cacheFiltersKey={CHANGE_FILTERS_KEY}
      rowIdentifier={(row) => row.uuid}
      onDoubleClick={openAccount}
      defaultPageSize={CASE_DEFAULT_PAGE_SIZE}
      rowsPerPageOptions={CASE_ROWS_PER_PAGE_OPTIONS}
    />
  );
}

function AccountUpdatesPage({ history }) {
  const classes = useStyles();
  const intl = useIntl();
  const rights = useSelector((s) => s.core?.user?.i_user?.rights ?? []);
  const search = new URLSearchParams(history?.location?.search ?? '');
  const [linkedReason] = useState(search.get('reason'));
  const [tab, setTab] = useState(
    search.get('tab') === TAB_CHANGE_OF_ACCOUNT ? TAB_CHANGE_OF_ACCOUNT : TAB_ACCOUNT_CORRECTIONS,
  );
  useEffect(() => {
    if (history?.location?.search) history.replace(history.location.pathname);
  }, []);

  if (!rights.includes(RIGHT_ACCOUNT_CORRECTION_SEARCH)) return null;

  const t = (key) => formatMessage(intl, MODULE_NAME, key);
  const isSelected = (value) => value === tab;
  const tabStyle = (value) => (isSelected(value) ? classes.selectedTab : classes.unselectedTab);
  const onChange = (_, value) => setTab(value);

  return (
    <div className={classes.page}>
      <Helmet title={t('accountUpdates.page.title')} />
      <Paper className={classes.paper}>
        <Grid container className={`${classes.tableTitle} ${classes.tabs}`}>
          <Tab
            onChange={onChange}
            className={tabStyle(TAB_ACCOUNT_CORRECTIONS)}
            selected={isSelected(TAB_ACCOUNT_CORRECTIONS)}
            value={TAB_ACCOUNT_CORRECTIONS}
            label={t('accountUpdates.tab.corrections')}
          />
          <Tab
            onChange={onChange}
            className={tabStyle(TAB_CHANGE_OF_ACCOUNT)}
            selected={isSelected(TAB_CHANGE_OF_ACCOUNT)}
            value={TAB_CHANGE_OF_ACCOUNT}
            label={t('accountUpdates.tab.change')}
          />
        </Grid>
        <PublishedComponent
          pubRef="policyHolder.TabPanel"
          module={MODULE_NAME}
          index={TAB_ACCOUNT_CORRECTIONS}
          value={tab}
        >
          {tab === TAB_ACCOUNT_CORRECTIONS && <CorrectionsPanel history={history} linkedReason={linkedReason} />}
        </PublishedComponent>
        <PublishedComponent
          pubRef="policyHolder.TabPanel"
          module={MODULE_NAME}
          index={TAB_CHANGE_OF_ACCOUNT}
          value={tab}
        >
          {tab === TAB_CHANGE_OF_ACCOUNT && <ChangeOfAccountPanel history={history} />}
        </PublishedComponent>
      </Paper>
    </div>
  );
}

export default AccountUpdatesPage;
