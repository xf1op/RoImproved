;// bundle: eventtracker___5ee076ecf106d696aeb98ea3acf1b82f_m
;// files: Events/ET.js

;// Events/ET.js
EventTracker=new function(){var self=this;self.logMetrics=false;self.transmitMetrics=false;self.localEventLog=[];self.start=function(){};self.endSuccess=function(){};self.endCancel=function(){};self.endFailure=function(){};self.fireEvent=function(){};};

;//Bundle detector
Roblox && Roblox.BundleDetector && Roblox.BundleDetector.bundleDetected('eventtracker');