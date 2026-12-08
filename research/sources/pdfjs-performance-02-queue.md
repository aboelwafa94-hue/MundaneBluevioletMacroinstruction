Source: https://github.com/mozilla/pdf.js/blob/master/web/pdf_rendering_queue.js
Title: pdf.js/web/pdf_rendering_queue.js at master · mozilla/pdf.js · GitHub
Fetched: 2026-12-08T10:04:42.424Z

[Skip to content](https://github.com/mozilla/pdf.js/blob/master/web/pdf_rendering_queue.js#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/mozilla/pdf.js/blob/master/web/pdf_rendering_queue.js) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/mozilla/pdf.js/blob/master/web/pdf_rendering_queue.js) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/mozilla/pdf.js/blob/master/web/pdf_rendering_queue.js) to refresh your session.Dismiss alert

{{ message }}

## Collapse file tree

## Files

master

Search this repository(forward slash)` forward slash/`

/

# pdf\_rendering\_queue.js

Copy path

Blame

More file actions

Blame

More file actions

## Latest commit

[![Snuffleupagus](https://avatars.githubusercontent.com/u/2692120?v=4&size=40)](https://github.com/Snuffleupagus)[Snuffleupagus](https://github.com/mozilla/pdf.js/commits?author=Snuffleupagus)

[\[api-major\] Remove support for using `PDFPageView` standalone](https://github.com/mozilla/pdf.js/commit/9e9831129358f2a730f5a34b54fdd8b2ebb31feb)

Open commit detailsfailure

last monthNov 4, 2026

[9e98311](https://github.com/mozilla/pdf.js/commit/9e9831129358f2a730f5a34b54fdd8b2ebb31feb) · last monthNov 4, 2026

## History

[History](https://github.com/mozilla/pdf.js/commits/master/web/pdf_rendering_queue.js)

Open commit details

[View commit history for this file.](https://github.com/mozilla/pdf.js/commits/master/web/pdf_rendering_queue.js) History

226 lines (198 loc) · 6.09 KB

/

# pdf\_rendering\_queue.js

Copy path

Top

## File metadata and controls

- Code

- Blame


226 lines (198 loc) · 6.09 KB

[Raw](https://github.com/mozilla/pdf.js/raw/refs/heads/master/web/pdf_rendering_queue.js)

Copy raw file

Download raw file

You must be signed in to make or propose changes

More edit options

Open symbols panel

Edit and raw actions

1

2

3

4

5

6

7

8

9

10

11

12

13

14

15

16

17

18

19

20

21

22

23

24

25

26

27

28

29

30

31

32

33

34

35

36

37

38

39

40

41

42

43

44

45

46

47

48

49

50

51

52

53

54

55

56

57

58

59

60

61

62

63

64

65

66

67

68

69

70

71

72

73

74

75

76

77

78

79

80

81

82

83

84

85

86

87

88

89

90

91

92

93

94

95

96

97

98

99

100

101

102

103

104

105

106

107

108

109

110

111

112

113

114

115

116

117

118

119

120

121

122

123

124

125

126

127

128

129

130

131

132

133

134

135

136

137

138

139

140

141

142

143

144

145

146

147

148

149

150

151

152

153

154

155

156

157

158

159

160

161

162

163

164

165

166

167

168

169

170

171

172

173

174

175

176

177

178

179

180

181

182

183

184

185

186

187

188

189

190

191

192

193

194

195

196

197

198

199

200

201

202

203

204

205

206

207

208

209

210

211

212

213

214

215

216

217

218

219

220

221

222

223

224

225

226

/\\* Copyright 2012 Mozilla Foundation

\*

\\* Licensed under the Apache License, Version 2.0 (the "License");

\\* you may not use this file except in compliance with the License.

\\* You may obtain a copy of the License at

\*

\\* http://www.apache.org/licenses/LICENSE-2.0

\*

\\* Unless required by applicable law or agreed to in writing, software

\\* distributed under the License is distributed on an "AS IS" BASIS,

\\* WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.

\\* See the License for the specific language governing permissions and

\\* limitations under the License.

\*/

/\\*\\* @typedef {import("./pdf\_viewer").PDFViewer} PDFViewer \*/

// eslint-disable-next-line max-len

/\\*\\* @typedef {import("./pdf\_thumbnail\_viewer").PDFThumbnailViewer} PDFThumbnailViewer \*/

/\\*\\* @typedef {import("./renderable\_view").RenderableView} RenderableView \*/

import{RenderingCancelledException}from"pdfjs-lib";

import{RenderingStates}from"./renderable\_view.js";

constCLEANUP\_TIMEOUT=30000;

/\*\*

\\* Controls rendering of the views for pages and thumbnails.

\*/

classPDFRenderingQueue{

#highestPriorityPage =null;

#idleTimeout =null;

#pdfThumbnailViewer =null;

#pdfViewer =null;

isThumbnailViewEnabled=false;

onIdle=null;

printing=false;

/\*\*

\\* @param {PDFViewer} pdfViewer

\*/

setViewer(pdfViewer){

this.#pdfViewer =pdfViewer;

}

/\*\*

\\* @param {PDFThumbnailViewer} pdfThumbnailViewer

\*/

setThumbnailViewer(pdfThumbnailViewer){

this.#pdfThumbnailViewer =pdfThumbnailViewer;

}

/\*\*

\\* @param {RenderableView} view

\\* @returns {boolean}

\*/

isHighestPriority(view){

returnthis.#highestPriorityPage ===view.renderingId;

}

/\*\*

\\* @param {object} currentlyVisiblePages

\*/

renderHighestPriority(currentlyVisiblePages){

if(this.#idleTimeout){

clearTimeout(this.#idleTimeout);

this.#idleTimeout =null;

}

// Pages have a higher priority than thumbnails, so check them first.

if(this.#pdfViewer.forceRendering(currentlyVisiblePages)){

return;

}

// No pages needed rendering, so check thumbnails.

if(

this.isThumbnailViewEnabled&&

this.#pdfThumbnailViewer?.forceRendering()

){

return;

}

if(this.printing){

// If printing is currently ongoing do not reschedule cleanup.

return;

}

if(this.onIdle){

this.#idleTimeout =setTimeout(this.onIdle.bind(this),CLEANUP\_TIMEOUT);

}

}

/\*\*

\\* @param {object} visible

\\* @param {Array} views

\\* @param {boolean} scrolledDown

\\* @param {boolean} \[preRenderExtra\]

\\* @param {boolean} \[ignoreDetailViews\]

\*/

getHighestPriority(

visible,

views,

scrolledDown,

preRenderExtra=false,

ignoreDetailViews=false

){

/\*\*

\\* The state has changed. Figure out which page has the highest priority to

\\* render next (if any).

\*

\\* Priority:

\\* 1\. visible pages

\\* 2\. zoomed-in partial views of visible pages, unless \`ignoreDetailViews\`

\\* 3\. if last scrolled down, the page after the visible pages, or

\\* if last scrolled up, the page before the visible pages

\*/

constvisibleViews=visible.views,

numVisible=visibleViews.length;

if(numVisible===0){

returnnull;

}

for(leti=0;i<numVisible;i++){

constview=visibleViews\[i\].view;

if(!this.isViewFinished(view)){

returnview;

}

}

if(!ignoreDetailViews){

for(leti=0;i<numVisible;i++){

const{ detailView }=visibleViews\[i\].view;

if(detailView&&!this.isViewFinished(detailView)){

returndetailView;

}

}

}

constfirstId=visible.first.id,

lastId=visible.last.id;

// All the visible views have rendered; try to handle any "holes" in the

// page layout (can happen e.g. with spreadModes at higher zoom levels).

if(lastId-firstId+1>numVisible){

constvisibleIds=visible.ids;

for(leti=1,ii=lastId-firstId;i<ii;i++){

constholeId=scrolledDown ? firstId+i : lastId-i;

if(visibleIds.has(holeId)){

continue;

}

constholeView=views\[holeId-1\];

if(!this.isViewFinished(holeView)){

returnholeView;

}

}

}

// All the visible views have rendered; try to render next/previous page.

// (IDs start at 1, so no need to add 1 when \`scrolledDown === true\`.)

letpreRenderIndex=scrolledDown ? lastId : firstId-2;

letpreRenderView=views\[preRenderIndex\];

if(preRenderView&&!this.isViewFinished(preRenderView)){

returnpreRenderView;

}

if(preRenderExtra){

preRenderIndex+=scrolledDown ? 1 : -1;

preRenderView=views\[preRenderIndex\];

if(preRenderView&&!this.isViewFinished(preRenderView)){

returnpreRenderView;

}

}

// Everything that needs to be rendered has been.

returnnull;

}

/\*\*

\\* @param {RenderableView} view

\\* @returns {boolean}

\*/

isViewFinished(view){

returnview.renderingState===RenderingStates.FINISHED;

}

/\*\*

\\* Render a page or thumbnail view. This calls the appropriate function

\\* based on the views state. If the view is already rendered it will return

\\* \`false\`.

\\* @param {RenderableView} view

\*/

renderView(view){

switch(view.renderingState){

caseRenderingStates.FINISHED:

returnfalse;

caseRenderingStates.PAUSED:

this.#highestPriorityPage =view.renderingId;

view.resume();

break;

caseRenderingStates.RUNNING:

this.#highestPriorityPage =view.renderingId;

break;

caseRenderingStates.INITIAL:

this.#highestPriorityPage =view.renderingId;

view

.draw()

.finally(()=>{

this.renderHighestPriority();

})

.catch(reason=>{

if(reasoninstanceofRenderingCancelledException){

return;

}

console.error("renderView:",reason);

});

break;

}

returntrue;

}

}

export{PDFRenderingQueue};

You can’t perform that action at this time.