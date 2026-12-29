import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useIntl } from 'react-intl';
import {
  Button, Grid, Tab, Typography,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import Alert from '@material-ui/lab/Alert';
import EditIcon from '@material-ui/icons/Edit';
import {
  formatDateFromISO, formatMessage, formatMessageWithValues, journalize, ProgressOrError, PublishedComponent,
  useModulesManager,
} from '@openimis/fe-core';
import { fetchSchoolDisability, updateSchoolDisability } from '../actions';
import { decId, parseCaseError } from '../utils/errors';
import SchoolDisabilityDialog from './SchoolDisabilityDialog';
import {
  MODULE_NAME, RIGHT_CASE_VIEW, RIGHT_MEMBER_UPDATE, SCHOOL_TAB_VALUE,
} from '../constants';

const useStyles = makeStyles((theme) => ({
  panel: { padding: theme.spacing(2) },
  notice: { marginBottom: theme.spacing(2) },
}));

export function SchoolDisabilityTabLabel({
  onChange, tabStyle, isSelected, individual, rights = [],
}) {
  const intl = useIntl();
  if (!individual || !rights.includes(RIGHT_CASE_VIEW)) return null;
  return (
    <Tab
      onChange={onChange}
      className={tabStyle(SCHOOL_TAB_VALUE)}
      selected={isSelected(SCHOOL_TAB_VALUE)}
      value={SCHOOL_TAB_VALUE}
      label={formatMessage(intl, MODULE_NAME, 'tab.schoolDisability')}
    />
  );
}

export function SchoolDisabilityTabPanel({ value, individual, rights = [] }) {
  const intl = useIntl();
  const classes = useStyles();
  const dispatch = useDispatch();
  const modulesManager = useModulesManager();
  const t = (id) => formatMessage(intl, MODULE_NAME, id);
  const state = useSelector((s) => s.caseManagement);
  const submitting = state?.submittingMutation;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const sent = useRef(false);

  const individualId = decId(individual?.id);
  const shown = value === SCHOOL_TAB_VALUE && !!individualId && rights.includes(RIGHT_CASE_VIEW);
  const load = () => dispatch(fetchSchoolDisability(individualId));

  useEffect(() => { if (shown) load(); }, [shown, individualId]);

  useEffect(() => {
    if (submitting || !sent.current) return;
    sent.current = false;
    dispatch(journalize(state?.mutation));
    const failed = parseCaseError(state?.mutation);
    setError(failed);
    if (!failed) {
      setOpen(false);
      load();
    }
  }, [submitting]);

  if (!shown) return null;
  const answers = state?.schoolDisability;

  const submit = (values) => {
    sent.current = true;
    dispatch(updateSchoolDisability(
      { ...values, groupId: answers.groupId, individualId }, t('mutation.updateSchoolDisability'),
    ));
  };

  const disabilityText = () => {
    if (!answers.disabilities) return t('schoolDisability.notAnswered');
    if (!answers.disabilities.length) return t('value.DISABILITY_NONE');
    return answers.disabilities.map((d) => t(`value.DISABILITY_${d.toUpperCase()}`)).join(', ');
  };

  const fact = (label, text) => (
    <Grid item xs={12} sm={4}>
      <Typography variant="caption" color="textSecondary">{t(label)}</Typography>
      <Typography>{text}</Typography>
    </Grid>
  );

  return (
    <PublishedComponent pubRef="policyHolder.TabPanel" module={MODULE_NAME} index={SCHOOL_TAB_VALUE} value={value}>
      <div className={classes.panel}>
        <ProgressOrError progress={!state?.schoolDisabilityLoaded} error={state?.schoolDisabilityError} />
        {state?.schoolDisabilityLoaded && !state?.schoolDisabilityError && !answers && (
          <Typography>{t('schoolDisability.noHousehold')}</Typography>
        )}
        {!!answers && (
          <>
            {answers.waiting && (
              <Alert severity="info" className={classes.notice}>{t('schoolDisability.waiting')}</Alert>
            )}
            {answers.surveyDisability && (
              <Alert severity="info" className={classes.notice}>{t('schoolDisability.surveyDisability')}</Alert>
            )}
            <Grid container spacing={2} alignItems="center">
              {fact('field.school', answers.school
                ? t(`value.SCHOOL_${answers.school}`) : t('schoolDisability.notAnswered'))}
              {fact('field.disability', disabilityText())}
              {fact('schoolDisability.confirmed', answers.confirmedAt
                ? formatMessageWithValues(intl, MODULE_NAME, 'schoolDisability.confirmedBy', {
                  date: formatDateFromISO(modulesManager, intl, answers.confirmedAt), by: answers.confirmedBy ?? '',
                }) : t('schoolDisability.notConfirmed'))}
            </Grid>
            {rights.includes(RIGHT_MEMBER_UPDATE) && !answers.waiting && (
              <Grid container justifyContent="flex-end">
                <Button color="primary" startIcon={<EditIcon />} onClick={() => { setError(null); setOpen(true); }}>
                  {t('schoolDisability.update')}
                </Button>
              </Grid>
            )}
          </>
        )}
        {open && (
          <SchoolDisabilityDialog
            answers={answers}
            error={error}
            submitting={submitting}
            onClose={() => setOpen(false)}
            onSubmit={submit}
          />
        )}
      </div>
    </PublishedComponent>
  );
}
