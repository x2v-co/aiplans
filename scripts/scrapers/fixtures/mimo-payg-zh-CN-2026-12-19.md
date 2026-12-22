# API 定价

**Xiaomi MiMo API 的按量计费使用开放平台普通 API Key，并按实际 Token 用量消耗账户余额，与 Token Plan 套餐额度不互通。** 

<div className='mdx-highlight mdx-highlight-info' data-highlight-icon='info'>

**计费说明**

- 计费单位：国内：元 / 百万 tokens ；海外：美元 / 百万 tokens

- 缓存命中：当请求的前缀内容命中 Prompt Cache 时，按命中缓存价格计费

- 缓存写入： 限时免费

- ASR 系列模型按照输入音频时长计费：时长统计精确到秒，最终折算成小时计费

- 联网搜索按调用次数独立计费，不含在 Token 价格中

</div>

### 模型国内定价

**语言模型**

<table>
<colgroup>
<col style="width: 11.45%" />
<col style="width: 44.67%" />
<col style="width: 15.01%" />
<col style="width: 17.41%" />
<col style="width: 11.459999999999994%" />
</colgroup>
<thead>
<tr>
<th><span style="display: inline-block; width: 100%; text-align: left;">**推理类型**</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**模型名称**</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输入（命中缓存）** </span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输入（未命中缓存）** </span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输出**</span></th>
</tr>
</thead>
<tbody>
<tr>
<td rowspan="3"><span style="display: inline-block; width: 100%; text-align: left;">**实时推理**</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-pro`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥0.025</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥3.00</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥6.00</span></td>
</tr>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-flash`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥0.02</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥1.00</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥2.00</span></td>
</tr>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-pro-ultraspeed`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥0.25</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥30.00</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥60.00</span></td>
</tr>
<tr>
<td rowspan="2"><span style="display: inline-block; width: 100%; text-align: left;">**批量推理**</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-pro`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥0.0125</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥1.50</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥3.00</span></td>
</tr>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-flash`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥0.01</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥0.50</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥1.00</span></td>
</tr>
</tbody>
</table>

> 不支持批量推理：`mimo-v2.6-pro-ultraspeed`

**ASR 系列** 

<table>
<colgroup>
<col style="width: 41.05%" />
<col style="width: 58.95%" />
</colgroup>
<thead>
<tr>
<th><span style="display: inline-block; width: 100%; text-align: left;">模型名称</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输入音频时长**</span></th>
</tr>
</thead>
<tbody>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.5-asr`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥0.5 /小时</span></td>
</tr>
</tbody>
</table>

**TTS 系列**

限时免费：`mimo-v2.5-tts`、`mimo-v2.5-tts-voiceclone`、`mimo-v2.5-tts-voicedesign` 

<br></br>

### 模型海外定价

**语言模型**

<table>
<colgroup>
<col style="width: 11.33%" />
<col style="width: 43.71%" />
<col style="width: 14.72%" />
<col style="width: 17.21%" />
<col style="width: 13.030000000000001%" />
</colgroup>
<thead>
<tr>
<th><span style="display: inline-block; width: 100%; text-align: left;">**推理类型**</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**模型名称**</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输入（命中缓存）** </span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输入（未命中缓存）** </span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输出**</span></th>
</tr>
</thead>
<tbody>
<tr>
<td rowspan="3"><span style="display: inline-block; width: 100%; text-align: left;">**实时推理**</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-pro`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.0036</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.435</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.87</span></td>
</tr>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-flash`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.0028</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.14</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.28</span></td>
</tr>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-pro-ultraspeed`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.036</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$4.35</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$8.7</span></td>
</tr>
<tr>
<td rowspan="2"><span style="display: inline-block; width: 100%; text-align: left;">**批量推理**</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-pro`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.0018</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.2175</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.435</span></td>
</tr>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.6-flash`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.0014</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.07</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.14</span></td>
</tr>
</tbody>
</table>

> 不支持批量推理：`mimo-v2.6-pro-ultraspeed`

**ASR 系列** 

<table>
<colgroup>
<col style="width: 40.94%" />
<col style="width: 59.06%" />
</colgroup>
<thead>
<tr>
<th><span style="display: inline-block; width: 100%; text-align: left;">**模型名称**</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**输入音频时长**</span></th>
</tr>
</thead>
<tbody>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">`mimo-v2.5-asr`</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$0.074 /小时</span></td>
</tr>
</tbody>
</table>

**TTS 系列**

限时免费：`mimo-v2.5-tts`、`mimo-v2.5-tts-voiceclone`、`mimo-v2.5-tts-voicedesign`

<br></br>

### 联网服务插件定价

<table>
<colgroup>
<col style="width: 23.38%" />
<col style="width: 23.38%" />
<col style="width: 53.24%" />
</colgroup>
<thead>
<tr>
<th><span style="display: inline-block; width: 100%; text-align: left;">**服务项**</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**价格**</span></th>
<th><span style="display: inline-block; width: 100%; text-align: left;">**说明**</span></th>
</tr>
</thead>
<tbody>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">国内联网服务</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">¥16 /1000 次</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">包含网页搜索和网页解析，用于国内区域联网搜索相关内容</span></td>
</tr>
<tr>
<td><span style="display: inline-block; width: 100%; text-align: left;">海外联网服务</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">$5 /1000 次</span></td>
<td><span style="display: inline-block; width: 100%; text-align: left;">包含网页搜索和网页解析，用于海外区域联网搜索相关内容</span></td>
</tr>
</tbody>
</table>
