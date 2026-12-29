import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import {
  Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormGroup,
  FormLabel, Radio, RadioGroup,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import Alert from '@material-ui/lab/Alert';
import { formatMessage, TextInput } from '@openimis/fe-core';
import {
  CASE_DIALOG_MAX_WIDTH, DISABILITIES, MODULE_NAME, SCHOOL_CHOICES,
} from '../constants';

const useStyles = makeStyles((theme) => ({
  notice: { marginBottom: theme.spacing(2) },
  block: { display: 'block', marginBottom: theme.spacing(2) },
}));

function SchoolDisabilityDialog({
  answers, error, submitting, onClose, onSubmit,
}) {
  const intl = useIntl();
  const classes = useStyles();
  const t = (id) => formatMessage(intl, MODULE_NAME, id);
  const [school, setSchool] = useState(answers.school ?? '');
  const [hasDisability, setHasDisability] = useState(() => {
    if (!answers.disabilities) return '';
    return answers.disabilities.length ? 'yes' : 'no';
  });
  const [chosen, setChosen] = useState(answers.disabilities ?? []);
  const [reasonText, setReasonText] = useState('');

  const toggle = (name) => setChosen(
    chosen.includes(name) ? chosen.filter((d) => d !== name) : [...chosen, name],
  );
  const complete = !!school && (hasDisability === 'no' || (hasDisability === 'yes' && chosen.length > 0));

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth={CASE_DIALOG_MAX_WIDTH}>
      <DialogTitle>{t('schoolDisability.title')}</DialogTitle>
      <DialogContent>
        <Alert severity="info" className={classes.notice}>{t('schoolDisability.info')}</Alert>
        <FormControl component="fieldset" className={classes.block}>
          <FormLabel component="legend">{t('field.school')}</FormLabel>
          <RadioGroup row value={school} onChange={(e) => setSchool(e.target.value)}>
            {SCHOOL_CHOICES.map((c) => (
              <FormControlLabel key={c} value={c} control={<Radio color="primary" />} label={t(`value.SCHOOL_${c}`)} />
            ))}
          </RadioGroup>
        </FormControl>
        <FormControl component="fieldset" className={classes.block}>
          <FormLabel component="legend">{t('schoolDisability.hasDisability')}</FormLabel>
          <RadioGroup row value={hasDisability} onChange={(e) => setHasDisability(e.target.value)}>
            {['no', 'yes'].map((c) => (
              <FormControlLabel key={c} value={c} control={<Radio color="primary" />} label={t(c)} />
            ))}
          </RadioGroup>
          {hasDisability === 'yes' && (
            <FormGroup>
              {DISABILITIES.map((d) => (
                <FormControlLabel
                  key={d}
                  control={<Checkbox color="primary" checked={chosen.includes(d)} onChange={() => toggle(d)} />}
                  label={t(`value.DISABILITY_${d.toUpperCase()}`)}
                />
              ))}
            </FormGroup>
          )}
        </FormControl>
        <TextInput
          module={MODULE_NAME}
          label="schoolDisability.remarks"
          value={reasonText}
          onChange={setReasonText}
          multiline
          rows={2}
        />
        {!!error && <Alert severity="error">{error.detail || error.message}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('dialog.cancel')}</Button>
        <Button
          color="primary"
          disabled={!complete || submitting}
          onClick={() => onSubmit({
            school, disabilities: hasDisability === 'yes' ? chosen : [], reasonText: (reasonText ?? '').trim(),
          })}
        >
          {t('schoolDisability.send')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default SchoolDisabilityDialog;
