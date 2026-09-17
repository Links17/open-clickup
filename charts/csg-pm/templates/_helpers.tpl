{{- define "csg-pm.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "csg-pm.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "csg-pm.secretName" -}}
{{- default (printf "%s-secret" (include "csg-pm.fullname" .)) .Values.secret.name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "csg-pm.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
app.kubernetes.io/name: {{ include "csg-pm.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "csg-pm.selectorLabels" -}}
app.kubernetes.io/name: {{ include "csg-pm.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "csg-pm.image" -}}
{{- $repo := required "image.repository is required" .Values.image.repository -}}
{{- $tag := default "latest" .Values.image.tag -}}
{{- printf "%s:%s" $repo $tag -}}
{{- end -}}
