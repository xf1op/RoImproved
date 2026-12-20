(function(g){
"use strict";
var noop=function(){};
var scope={setUser:noop,setTag:noop,setTags:noop,setExtra:noop,setExtras:noop,setContext:noop,setLevel:noop,setFingerprint:noop,setTransactionName:noop,addBreadcrumb:noop,clear:noop,clone:function(){return scope},getSpan:function(){return null}};
var hub={getScope:function(){return scope},getIsolationScope:function(){return scope},configureScope:function(fn){if(typeof fn==="function")fn(scope)},withScope:function(fn){if(typeof fn==="function")fn(scope)},captureException:noop,captureMessage:noop,captureEvent:noop,addBreadcrumb:noop};
var api={init:noop,captureException:noop,captureMessage:noop,captureEvent:noop,captureFeedback:noop,addBreadcrumb:noop,setUser:noop,setTag:noop,setTags:noop,setExtra:noop,setContext:noop,setLevel:noop,configureScope:function(fn){if(typeof fn==="function")fn(scope)},withScope:function(fn){if(typeof fn==="function")fn(scope)},getCurrentHub:function(){return hub},getCurrentScope:function(){return scope},getIsolationScope:function(){return scope},startTransaction:function(){return {finish:noop,end:noop,setStatus:noop,setTag:noop,setData:noop}},startSpan:function(options,fn){var span={end:noop,finish:noop,setAttribute:noop,setStatus:noop};return typeof fn==="function"?fn(span):span},flush:function(){return Promise.resolve(true)},close:function(){return Promise.resolve(true)},isInitialized:function(){return false},lastEventId:function(){return undefined},Hub:function(){return hub},Scope:function(){return scope}};
g.SENTRY_RELEASE={id:"disabled"};g.Sentry=api;g.__rbxSentryQueue=[];
if(g.Roblox&&g.Roblox.BundleDetector)g.Roblox.BundleDetector.bundleDetected(document.currentScript&&document.currentScript.getAttribute("data-bundlename")||"Sentry");
})(typeof window!=="undefined"?window:globalThis);
